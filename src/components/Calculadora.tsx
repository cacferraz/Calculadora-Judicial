"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { type Indices, calcular, normalizarIndices } from "@/lib/calc";
import { INDICES_EMBUTIDOS } from "@/lib/fallback-indices";
import { type FormState, formInicial, formParaEntrada, hojeNoForm } from "@/lib/form";
import CalculosSalvos from "./CalculosSalvos";
import Fundamentos from "./Fundamentos";
import FormularioCalculo from "./FormularioCalculo";
import { Avisos, Memorial, ResumoResultado } from "./Resultado";
import TabelaIndices, { type MetaIndices } from "./TabelaIndices";
import { Aviso } from "./ui";

type Aba = "calculadora" | "indices" | "salvos" | "fundamentos";

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: "calculadora", rotulo: "Calculadora" },
  { id: "indices", rotulo: "Índices" },
  { id: "salvos", rotulo: "Cálculos salvos" },
  { id: "fundamentos", rotulo: "Fundamentos" },
];

export default function Calculadora() {
  const [aba, setAba] = useState<Aba>("calculadora");
  const [form, setForm] = useState<FormState>(() => formInicial());
  const [indices, setIndices] = useState<Indices>(() => normalizarIndices(INDICES_EMBUTIDOS));
  const [meta, setMeta] = useState<MetaIndices>({ fonte: "embutida", atualizadoEm: null });
  const [atualizando, setAtualizando] = useState(false);
  const [versaoSalvos, setVersaoSalvos] = useState(0);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  // data final padrão = hoje (fuso de Brasília)
  useEffect(() => {
    setForm((f) => (f.dataFinal ? f : { ...f, dataFinal: hojeNoForm() }));
  }, []);

  const carregarIndices = useCallback(async (forcar: boolean) => {
    setAtualizando(true);
    try {
      const r = await fetch(`/api/indices${forcar ? "?refresh=1" : ""}`, { cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      setIndices(normalizarIndices(j.dados));
      setMeta({ fonte: j.fonte, atualizadoEm: j.atualizadoEm, erro: j.erro });
    } catch {
      setMeta((m) => ({ ...m, erro: "Não foi possível atualizar os índices; usando os dados já carregados." }));
    } finally {
      setAtualizando(false);
    }
  }, []);

  useEffect(() => {
    void carregarIndices(false);
  }, [carregarIndices]);

  const conv = useMemo(() => formParaEntrada(form), [form]);
  const resultado = useMemo(() => (conv.entrada ? calcular(conv.entrada, indices) : null), [conv, indices]);
  const valido = !!(conv.entrada && resultado && resultado.erros.length === 0);

  const salvar = async () => {
    if (!conv.entrada || !resultado || !valido) return;
    const titulo = form.titulo.trim() || window.prompt("Título para salvar o cálculo:")?.trim() || "";
    if (!titulo) return;
    setSalvando(true);
    setMsg(null);
    try {
      const r = await fetch("/api/calculos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo,
          processo: form.processo,
          entrada: { ...form, titulo },
          resumo: { total: resultado.totais.total, dataFinal: conv.entrada.dataFinal },
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Falha ao salvar.");
      setForm((f) => ({ ...f, titulo }));
      setVersaoSalvos((v) => v + 1);
      setMsg({ tipo: "ok", texto: "Cálculo salvo com sucesso." });
    } catch (e) {
      setMsg({ tipo: "erro", texto: e instanceof Error ? e.message : "Falha ao salvar." });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="min-h-screen">
      <header className="bg-slate-900 text-white print:hidden">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-300">
                Direito civil · Execução
              </div>
              <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Calculadora de Atualização do Valor da Causa</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                Correção monetária, juros de mora (Selic / taxa legal), honorários e penalidades do art. 523, § 1º, do
                CPC — conforme CC arts. 389 e 406, Lei 14.905/2024 e Tema 1.368/STJ.
              </p>
            </div>
          </div>
          <nav className="mt-5 flex gap-1 overflow-x-auto">
            {ABAS.map((a) => (
              <button
                key={a.id}
                onClick={() => setAba(a.id)}
                className={`whitespace-nowrap rounded-t-lg px-4 py-2 text-sm font-medium transition ${
                  aba === a.id ? "bg-slate-100 text-slate-900" : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {a.rotulo}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {aba === "calculadora" && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div className="print:hidden">
              <FormularioCalculo form={form} setForm={setForm} />
            </div>

            <aside className="space-y-4">
              <div className="space-y-4 lg:sticky lg:top-4">
                {conv.erro && <Aviso tipo="warn">{conv.erro}</Aviso>}
                {resultado && <Avisos resultado={resultado} />}
                {conv.entrada && resultado && valido && (
                  <>
                    <ResumoResultado
                      resultado={resultado}
                      entrada={conv.entrada}
                      titulo={form.titulo}
                      processo={form.processo}
                    />
                    <div className="flex flex-wrap gap-2 print:hidden">
                      <button
                        onClick={salvar}
                        disabled={salvando}
                        className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
                      >
                        {salvando ? "Salvando…" : "Salvar cálculo"}
                      </button>
                      <button
                        onClick={() => window.print()}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Imprimir / PDF
                      </button>
                      <button
                        onClick={() => {
                          setForm({ ...formInicial(), dataFinal: hojeNoForm() });
                          setMsg(null);
                        }}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Novo
                      </button>
                    </div>
                    {msg && <Aviso tipo={msg.tipo === "ok" ? "info" : "erro"}>{msg.texto}</Aviso>}
                  </>
                )}
              </div>
            </aside>

            {conv.entrada && resultado && valido && (
              <section className="lg:col-span-2">
                <h2 className="mb-3 text-lg font-semibold text-slate-900">Memorial de cálculo</h2>
                <p className="mb-3 text-xs text-slate-500">
                  Detalhamento mês a mês de cada valor. Clique para expandir.
                </p>
                <Memorial resultado={resultado} />
              </section>
            )}
          </div>
        )}

        {aba === "indices" && (
          <TabelaIndices
            indices={indices}
            meta={meta}
            atualizando={atualizando}
            onAtualizar={() => void carregarIndices(true)}
          />
        )}

        {aba === "salvos" && (
          <CalculosSalvos
            versao={versaoSalvos}
            onAbrir={(f) => {
              setForm({ ...formInicial(), ...f });
              setAba("calculadora");
              setMsg(null);
            }}
          />
        )}

        {aba === "fundamentos" && <Fundamentos />}
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-8 text-center text-xs text-slate-500 print:hidden sm:px-6">
        Índices: Banco Central do Brasil (SGS) e IBGE. Ferramenta de apoio — confira o resultado com a decisão
        exequenda.
      </footer>
    </div>
  );
}
