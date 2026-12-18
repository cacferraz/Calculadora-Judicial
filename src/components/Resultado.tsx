"use client";

import {
  type Entrada,
  type ParcelaCalculada,
  type Regra,
  type Resultado,
  brl,
  dataBR,
  mesBR,
  pct,
} from "@/lib/calc";
import { Aviso } from "./ui";

const ROTULO_REGRA: Record<Regra, string> = {
  selic: "Selic",
  ipca: "IPCA",
  ipca_legal: "IPCA + taxa legal",
  ipca_conv: "IPCA + juros conv.",
};

const ROTULO_MODO: Record<Entrada["modo"], string> = {
  automatico: "Selic até 29/08/2024 → IPCA + taxa legal (STJ / Lei 14.905/2024)",
  selic: "Selic em todo o período",
  ipca_legal: "IPCA + taxa legal em todo o período",
  convencionado: "IPCA + juros convencionados",
};

function Linha({
  rotulo,
  valor,
  detalhe,
  destaque,
  sinal,
}: {
  rotulo: string;
  valor: number;
  detalhe?: string;
  destaque?: boolean;
  sinal?: "+" | "−" | "=";
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-3 py-1.5 ${
        destaque ? "border-t border-slate-300 pt-2.5 font-semibold text-slate-900" : "text-slate-700"
      }`}
    >
      <div className="min-w-0">
        <div className="text-sm">
          {sinal && <span className="mr-1.5 inline-block w-3 text-slate-400">{sinal}</span>}
          {rotulo}
        </div>
        {detalhe && <div className="pl-[18px] text-[11px] leading-snug text-slate-500">{detalhe}</div>}
      </div>
      <div className="shrink-0 text-sm tabular-nums">{brl(valor)}</div>
    </div>
  );
}

export function ResumoResultado({
  resultado,
  entrada,
  titulo,
  processo,
}: {
  resultado: Resultado;
  entrada: Entrada;
  titulo: string;
  processo: string;
}) {
  const t = resultado.totais;
  const cumpr = entrada.cumprimento;
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl bg-slate-900 p-5 text-white shadow-lg">
        <div className="text-xs font-medium uppercase tracking-wider text-amber-300">
          Valor total atualizado em {dataBR(entrada.dataFinal)}
        </div>
        <div className="mt-1 text-3xl font-bold tabular-nums sm:text-4xl">{brl(t.total)}</div>
        <div className="mt-2 text-xs text-slate-300">
          Principal {brl(t.principal)} → acréscimo de{" "}
          <strong className="text-white">
            {t.principal > 0 ? pct(((t.total - t.principal) / t.principal) * 100) : "—"}
          </strong>
        </div>
        {(titulo || processo) && (
          <div className="mt-3 border-t border-white/10 pt-3 text-xs text-slate-300">
            {titulo && <div className="font-medium text-white">{titulo}</div>}
            {processo && <div>Processo nº {processo}</div>}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Composição do valor</h3>
        <Linha rotulo="Valor principal (nominal)" valor={t.principal} />
        {entrada.modo !== "selic" && (
          <Linha sinal="+" rotulo="Atualização monetária (IPCA)" valor={t.correcao} />
        )}
        {(entrada.modo === "automatico" || entrada.modo === "selic") && (
          <Linha
            sinal="+"
            rotulo="Selic (juros e correção, sem cumulação)"
            valor={t.selic}
            detalhe="Tema 1.368/STJ — período anterior à Lei 14.905/2024"
          />
        )}
        {entrada.modo !== "selic" && (
          <Linha
            sinal="+"
            rotulo={entrada.modo === "convencionado" ? "Juros convencionados" : "Juros de mora (taxa legal)"}
            valor={t.juros}
          />
        )}
        {entrada.modo === "selic" && t.correcao > 0 && (
          <Linha sinal="+" rotulo="Atualização monetária (IPCA) até o início dos juros" valor={t.correcao} />
        )}
        <Linha sinal="=" destaque rotulo="Débito atualizado" valor={t.debitoAtualizado} />

        {entrada.multaConv && (
          <Linha
            sinal="+"
            rotulo={`Pena convencional (${pct(entrada.multaConv.percentual)})`}
            valor={t.multaConvencional}
            detalhe={entrada.multaConv.base === "principal" ? "sobre o valor principal" : "sobre o valor atualizado"}
          />
        )}
        {entrada.despesas.length > 0 && <Linha sinal="+" rotulo="Custas e despesas atualizadas" valor={t.despesas} />}
        {entrada.honorarios.tipo !== "nenhum" && (
          <Linha sinal="+" rotulo="Honorários advocatícios" valor={t.honorarios} detalhe={t.honorariosDescricao} />
        )}
        {cumpr.ativo && (
          <>
            <Linha sinal="=" destaque rotulo="Subtotal da condenação" valor={t.subtotal} />
            {t.pagamentoParcial > 0 && (
              <Linha sinal="−" rotulo="Pagamento parcial (art. 523, § 2º)" valor={t.pagamentoParcial} />
            )}
            <Linha
              sinal="+"
              rotulo={`Multa — art. 523, § 1º (${pct(cumpr.multaPct)})`}
              valor={t.multa523}
              detalhe={`base de cálculo: ${brl(t.baseCumprimento)}`}
            />
            <Linha
              sinal="+"
              rotulo={`Honorários — art. 523, § 1º (${pct(cumpr.honorariosPct)})`}
              valor={t.honorarios523}
              detalhe={`base de cálculo: ${brl(t.baseCumprimento)}`}
            />
          </>
        )}
        <Linha sinal="=" destaque rotulo="Total geral" valor={t.total} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-600 shadow-sm">
        <span className="font-semibold text-slate-800">Critério: </span>
        {ROTULO_MODO[entrada.modo]}.
        {entrada.dataJuros && <> Juros de mora desde {dataBR(entrada.dataJuros)}.</>}
      </div>
    </div>
  );
}

function TabelaMemorial({ p }: { p: ParcelaCalculada }) {
  const r = p.res;
  return (
    <details className="group rounded-xl border border-slate-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm">
        <span className="font-medium text-slate-900">
          {p.item.descricao || "Valor"} — {brl(p.item.valor)} em {dataBR(p.item.data)}
        </span>
        <span className="flex items-center gap-3">
          <span className="font-semibold tabular-nums text-slate-900">{brl(r.total)}</span>
          <span className="text-slate-400 transition group-open:rotate-180">▾</span>
        </span>
      </summary>
      <div className="max-h-[28rem] overflow-auto border-t border-slate-200 print:max-h-none print:overflow-visible">
        <table className="w-full min-w-[760px] text-xs">
          <thead className="sticky top-0 bg-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-3 py-2">Período</th>
              <th className="px-3 py-2 text-right">Dias</th>
              <th className="px-3 py-2">Regra</th>
              <th className="px-3 py-2 text-right">Índice mês</th>
              <th className="px-3 py-2 text-right">Juros a.m.</th>
              <th className="px-3 py-2 text-right">Correção</th>
              <th className="px-3 py-2 text-right">Juros</th>
              <th className="px-3 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {r.linhas.map((l, i) => (
              <tr key={i} className="hover:bg-slate-50">
                <td className="px-3 py-1.5">
                  {dataBR(l.inicio)} a {dataBR(l.fim)}
                </td>
                <td className="px-3 py-1.5 text-right">
                  {l.dias}
                  {l.fracao < 1 && <span className="text-slate-400"> ({pct(l.fracao * 100, 1)})</span>}
                </td>
                <td className="px-3 py-1.5">{ROTULO_REGRA[l.regra]}</td>
                <td className="px-3 py-1.5 text-right" title={`Índice de ${mesBR(l.mes)}`}>
                  {pct(l.indice)}
                </td>
                <td className="px-3 py-1.5 text-right">{l.taxaJuros != null ? pct(l.taxaJuros, 4) : "—"}</td>
                <td className="px-3 py-1.5 text-right">{brl(l.correcao)}</td>
                <td className="px-3 py-1.5 text-right">{brl(l.juros)}</td>
                <td className="px-3 py-1.5 text-right font-medium">{brl(l.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function Memorial({ resultado }: { resultado: Resultado }) {
  const todas = [...resultado.parcelas, ...resultado.despesas, ...(resultado.honorariosFixo ? [resultado.honorariosFixo] : [])];
  if (todas.length === 0) return null;
  return (
    <div className="space-y-2">
      {resultado.parcelas.map((p, i) => (
        <TabelaMemorial key={`p${i}`} p={p} />
      ))}
      {resultado.despesas.map((p, i) => (
        <TabelaMemorial key={`d${i}`} p={p} />
      ))}
      {resultado.honorariosFixo && <TabelaMemorial p={resultado.honorariosFixo} />}
    </div>
  );
}

export function Avisos({ resultado }: { resultado: Resultado }) {
  if (resultado.erros.length === 0 && resultado.avisos.length === 0) return null;
  return (
    <div className="space-y-2">
      {resultado.erros.map((e, i) => (
        <Aviso key={i} tipo="erro">
          {e}
        </Aviso>
      ))}
      {resultado.avisos.length > 0 && (
        <Aviso tipo="warn">
          <strong>Atenção — índices ainda não divulgados:</strong>
          <ul className="mt-1 list-disc pl-4">
            {resultado.avisos.slice(0, 6).map((a, i) => (
              <li key={i}>{a}</li>
            ))}
            {resultado.avisos.length > 6 && <li>…e mais {resultado.avisos.length - 6} aviso(s).</li>}
          </ul>
        </Aviso>
      )}
    </div>
  );
}
