"use client";

import { useMemo, useState } from "react";
import { type Indices, mesBR, pct, serieTaxaLegal } from "@/lib/calc";
import { Aviso, inputCls } from "./ui";

export interface MetaIndices {
  fonte: "bcb" | "cache" | "embutida";
  atualizadoEm: string | null;
  erro?: string;
}

const FONTE: Record<MetaIndices["fonte"], string> = {
  bcb: "Banco Central do Brasil (SGS) — atualizado agora",
  cache: "Cache local (dados do Banco Central)",
  embutida: "Base embutida (dados do Banco Central)",
};

export default function TabelaIndices({
  indices,
  meta,
  atualizando,
  onAtualizar,
}: {
  indices: Indices;
  meta: MetaIndices;
  atualizando: boolean;
  onAtualizar: () => void;
}) {
  const taxaLegal = useMemo(() => serieTaxaLegal(indices), [indices]);
  const anos = useMemo(() => {
    const s = new Set<string>();
    for (const k of Object.keys(indices.ipca)) s.add(k.slice(0, 4));
    for (const k of Object.keys(indices.selic)) s.add(k.slice(0, 4));
    return [...s].sort().reverse();
  }, [indices]);
  const [ano, setAno] = useState<string>("");
  const anoSel = ano || anos[0] || "";

  const linhas = useMemo(() => {
    const out: { mes: string; selic?: number; ipca?: number; ipca15?: number; legal?: number }[] = [];
    for (let m = 12; m >= 1; m--) {
      const mes = `${anoSel}-${String(m).padStart(2, "0")}`;
      const l = {
        mes,
        selic: indices.selic[mes],
        ipca: indices.ipca[mes],
        ipca15: indices.ipca15[mes],
        legal: taxaLegal[mes],
      };
      if (l.selic != null || l.ipca != null || l.ipca15 != null || l.legal != null) out.push(l);
    }
    return out;
  }, [anoSel, indices, taxaLegal]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <div className="text-sm font-semibold text-slate-900">Índices utilizados</div>
          <div className="text-xs text-slate-500">
            Fonte: {FONTE[meta.fonte]}
            {meta.atualizadoEm && <> · {new Date(meta.atualizadoEm).toLocaleString("pt-BR")}</>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select className={`${inputCls} w-28`} value={anoSel} onChange={(e) => setAno(e.target.value)}>
            {anos.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={onAtualizar}
            disabled={atualizando}
            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
          >
            {atualizando ? "Atualizando…" : "Atualizar do Banco Central"}
          </button>
        </div>
      </div>

      {meta.erro && <Aviso tipo="warn">{meta.erro}</Aviso>}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-4 py-2.5">Competência</th>
              <th className="px-4 py-2.5 text-right">Selic (mês)</th>
              <th className="px-4 py-2.5 text-right">IPCA (mês)</th>
              <th className="px-4 py-2.5 text-right">IPCA-15 (mês)</th>
              <th className="px-4 py-2.5 text-right">Taxa legal (mês)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {linhas.map((l) => (
              <tr key={l.mes} className="hover:bg-slate-50">
                <td className="px-4 py-2 font-medium">{mesBR(l.mes)}</td>
                <td className="px-4 py-2 text-right">{pct(l.selic)}</td>
                <td className="px-4 py-2 text-right">{pct(l.ipca)}</td>
                <td className="px-4 py-2 text-right">{pct(l.ipca15)}</td>
                <td className="px-4 py-2 text-right font-semibold text-indigo-800">{pct(l.legal, 4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-relaxed text-slate-500">
        A taxa legal de cada mês é a Selic do mês anterior menos o IPCA-15 do mês anterior (Res. CMN 5.171/2024),
        com piso em zero. Séries SGS/BCB: Selic acumulada no mês (4390), IPCA (433) e IPCA-15 (7478). A Selic do mês
        corrente só é considerada após o fechamento do mês.
      </p>
    </div>
  );
}
