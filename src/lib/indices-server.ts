import { sql } from "drizzle-orm";
import { db } from "@/db";
import { indices } from "@/db/schema";
import { type Indices, type SerieMensal, normalizarIndices } from "./calc";
import { INDICES_EMBUTIDOS } from "./fallback-indices";

const TTL_MS = 6 * 60 * 60 * 1000;
/** Intervalo mínimo entre atualizações forçadas (?refresh=1) por instância. */
const INTERVALO_FORCAR_MS = 60 * 1000;
let ultimaForcadaEm = 0;

const SERIES = { selic: 4390, ipca: 433, ipca15: 7478 } as const;
type NomeSerie = keyof typeof SERIES;

export interface IndicesPayload {
  dados: Indices;
  fonte: "bcb" | "cache" | "embutida";
  atualizadoEm: string | null;
  erro?: string;
}

let memoria: { payload: IndicesPayload; em: number } | null = null;

function clonar(i: Indices): Indices {
  return { selic: { ...i.selic }, ipca: { ...i.ipca }, ipca15: { ...i.ipca15 } };
}

async function buscarSerieBCB(codigo: number): Promise<SerieMensal> {
  const agora = new Date();
  const fim = `${String(agora.getUTCDate()).padStart(2, "0")}/${String(agora.getUTCMonth() + 1).padStart(2, "0")}/${agora.getUTCFullYear()}`;
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados?formato=json&dataInicial=01/07/1994&dataFinal=${fim}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!r.ok) throw new Error(`BCB SGS ${codigo}: HTTP ${r.status}`);
  const arr = (await r.json()) as { data: string; valor: string }[];
  const out: SerieMensal = {};
  for (const row of arr) {
    const [, m, y] = row.data.split("/");
    const v = parseFloat(row.valor);
    if (Number.isFinite(v)) out[`${y}-${m}`] = v;
  }
  if (Object.keys(out).length < 12) throw new Error(`BCB SGS ${codigo}: resposta inesperada`);
  return out;
}

export async function carregarIndices(forcar = false): Promise<IndicesPayload> {
  // Cooldown: ?refresh=1 é público, então limitamos a frequência para não
  // permitir rajadas de chamadas ao BCB e de upserts no banco.
  if (forcar && Date.now() - ultimaForcadaEm < INTERVALO_FORCAR_MS) forcar = false;
  if (forcar) ultimaForcadaEm = Date.now();

  if (!forcar && memoria && Date.now() - memoria.em < TTL_MS) return memoria.payload;

  const dados = clonar(INDICES_EMBUTIDOS);
  let fonte: IndicesPayload["fonte"] = "embutida";
  let atualizadoEm: Date | null = null;
  let erro: string | undefined;

  // 1) cache no banco
  try {
    const rows = await db.select().from(indices);
    for (const r of rows) {
      const s = dados[r.serie as NomeSerie];
      if (s) s[r.ref] = r.valor;
      if (!atualizadoEm || r.atualizadoEm > atualizadoEm) atualizadoEm = r.atualizadoEm;
    }
    if (rows.length > 0) fonte = "cache";
  } catch (e) {
    erro = `Cache local indisponível: ${e instanceof Error ? e.message : "erro"}`;
  }

  // 2) atualização a partir do Banco Central
  const vencido = !atualizadoEm || Date.now() - atualizadoEm.getTime() > TTL_MS;
  if (forcar || vencido) {
    try {
      const [selic, ipca, ipca15] = await Promise.all([
        buscarSerieBCB(SERIES.selic),
        buscarSerieBCB(SERIES.ipca),
        buscarSerieBCB(SERIES.ipca15),
      ]);
      Object.assign(dados.selic, selic);
      Object.assign(dados.ipca, ipca);
      Object.assign(dados.ipca15, ipca15);
      fonte = "bcb";
      atualizadoEm = new Date();
      erro = undefined;

      try {
        const linhas = (Object.entries({ selic, ipca, ipca15 }) as [NomeSerie, SerieMensal][]).flatMap(
          ([serie, s]) => Object.entries(s).map(([ref, valor]) => ({ serie, ref, valor })),
        );
        await db
          .insert(indices)
          .values(linhas)
          .onConflictDoUpdate({
            target: [indices.serie, indices.ref],
            set: { valor: sql`excluded.valor`, atualizadoEm: sql`now()` },
          });
      } catch {
        /* cache é opcional */
      }
    } catch (e) {
      erro = `Não foi possível consultar o Banco Central agora (${e instanceof Error ? e.message : "erro"}). Usando dados ${fonte === "cache" ? "em cache" : "embutidos"}.`;
    }
  }

  const payload: IndicesPayload = {
    dados: normalizarIndices(dados),
    fonte,
    atualizadoEm: atualizadoEm ? atualizadoEm.toISOString() : null,
    erro,
  };
  memoria = { payload, em: erro ? Date.now() - TTL_MS + 5 * 60 * 1000 : Date.now() };
  return payload;
}
