"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { type Indices, calcular, normalizarIndices } from "@/lib/calc";
import { INDICES_EMBUTIDOS } from "@/lib/fallback-indices";
import { type FormState, formInicial, formParaEntrada, hojeNoForm } from "@/lib/form";
import { type EstadoSessao, PainelEntrar } from "./Acesso";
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

/** Assinatura vazia para useSyncExternalStore (a "fonte externa" é o relógio). */
const semInscricao = () => () => {};

/** Data de hoje (yyyy-mm-dd, fuso de Brasília) sem causar mismatch de hidratação. */
function useHoje(): string {
  return useSyncExternalStore(
    semInscricao,
    () => hojeNoForm(),
    () => "",
  );
}

export default function Calculadora() {
  const [aba, setAba] = useState<Aba>("calculadora");
  const [form, setForm] = useState<FormState>(() => formInicial());
  const [indices, setIndices] = useState<Indices>(() => normalizarIndices(INDICES_EMBUTIDOS));
  const [meta, setMeta] = useState<MetaIndices>({ fonte: "embutida", atualizadoEm: null });
  // O carregamento inicial já começa no mount; o indicador parte de `true`.
  const [atualizando, setAtualizando] = useState(true);
  const [versaoSalvos, setVersaoSalvos] = useState(0);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [sessao, setSessao] = useState<EstadoSessao>("verificando");
  const [painelEntrar, setPainelEntrar] = useState(false);

  // Verificação inicial da sessão (callbacks em .then — regra set-state-in-effect).
  useEffect(() => {
    let ativo = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
      .then((j: { configurado: boolean; autenticado: boolean }) => {
        if (!ativo) return;
        setSessao(!j.configurado ? "nao-configurado" : j.autenticado ? "com" : "sem");
      })
      .catch(() => {
        if (ativo) setSessao("sem");
      });
    return () => {
      ativo = false;
    };
  }, []);

  const aposEntrar = useCallback(() => {
    setSessao("com");
    setPainelEntrar(false);
    setMsg(null);
    setVersaoSalvos((v) => v + 1); // recarrega a lista de salvos
  }, []);

  const sessaoExpirada = useCallback(() => setSessao("sem"), []);

  const sair = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setSessao("sem");
      setVersaoSalvos((v) => v + 1);
      setMsg({ tipo: "ok", texto: "Sessão encerrada." });
    }
  }, []);

  // data final padrão = hoje (fuso de Brasília), sem efeito que faça setState
  const hoje = useHoje();
  const formEfetivo = useMemo<FormState>(
    () => (form.dataFinal ? form : { ...form, dataFinal: hoje }),
    [form, hoje],
  );

  // `buscarIndices` só busca e retorna os dados; os callbacks com setState
  // rodam dentro de .then (nunca sincronamente no corpo do efeito),
  // satisfazendo a regra react-hooks/set-state-in-effect.
  const buscarIndices = useCallback(async (forcar: boolean) => {
    const r = await fetch(`/api/indices${forcar ? "?refresh=1" : ""}`, { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return (await r.json()) as {
      dados: Indices;
      fonte: MetaIndices["fonte"];
      atualizadoEm: string | null;
      erro?: string;
    };
  }, []);

  const aplicarIndices = useCallback((j: Awaited<ReturnType<typeof buscarIndices>>) => {
    setIndices(normalizarIndices(j.dados));
    setMeta({ fonte: j.fonte, atualizadoEm: j.atualizadoEm, erro: j.erro });
  }, []);

  const falhaIndices = useCallback(() => {
    setMeta((m) => ({ ...m, erro: "Não foi possível atualizar os índices; usando os dados já carregados." }));
  }, []);

  useEffect(() => {
    let ativo = true;
    buscarIndices(false)
      .then(
        (j) => {
          if (ativo) aplicarIndices(j);
        },
        () => {
          if (ativo) falhaIndices();
        },
      )
      .finally(() => {
        if (ativo) setAtualizando(false);
      });
    return () => {
      ativo = false;
    };
  }, [buscarIndices, aplicarIndices, falhaIndices]);

  // Expande os memoriais durante a impressão e restaura depois.
  useEffect(() => {
    const expandir = () => {
      document.querySelectorAll<HTMLDetailsElement>("details").forEach((d) => {
        d.dataset.printOpen = d.open ? "1" : "0";
        d.open = true;
      });
    };
    const restaurar = () => {
      document.querySelectorAll<HTMLDetailsElement>("details[data-print-open]").forEach((d) => {
        d.open = d.dataset.printOpen === "1";
        delete d.dataset.printOpen;
      });
    };
    window.addEventListener("beforeprint", expandir);
    window.addEventListener("afterprint", restaurar);
    return () => {
      window.removeEventListener("beforeprint", expandir);
      window.removeEventListener("afterprint", restaurar);
    };
  }, []);

  const conv = useMemo(() => formParaEntrada(formEfetivo), [formEfetivo]);
  const resultado = useMemo(() => (conv.entrada ? calcular(conv.entrada, indices) : null), [conv, indices]);
  const valido = !!(conv.entrada && resultado && resultado.erros.length === 0);

  const salvar = async () => {
    if (!conv.entrada || !resultado || !valido) return;
    if (sessao !== "com") {
      setPainelEntrar(true);
      setMsg({ tipo: "erro", texto: "Entre na sua conta para salvar o cálculo." });
      return;
    }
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
          entrada: { ...formEfetivo, titulo },
          resumo: { total: resultado.totais.total, dataFinal: conv.entrada.dataFinal },
        }),
      });
      if (r.status === 401) {
        // Sessão expirou entre a verificação e o envio.
        setSessao("sem");
        setPainelEntrar(true);
        throw new Error("Sessão expirada — entre novamente para salvar.");
      }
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
          <div className="flex flex-wrap items-start justify-between gap-4">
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
            <div className="flex items-center gap-2 pt-1">
              {sessao === "verificando" && <span className="text-xs text-slate-400">Verificando sessão…</span>}
              {sessao === "nao-configurado" && (
                <span
                  title="Defina AUTH_PASSWORD no .env para habilitar cálculos salvos (ver README)"
                  className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-200"
                >
                  Salvos não configurados
                </span>
              )}
              {sessao === "sem" && (
                <button
                  onClick={() => setPainelEntrar((p) => !p)}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow hover:bg-slate-100"
                >
                  Entrar
                </button>
              )}
              {sessao === "com" && (
                <button
                  onClick={() => void sair()}
                  className="rounded-lg border border-white/25 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10"
                >
                  Sair
                </button>
              )}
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
          {painelEntrar && sessao !== "com" && (
            <div className="mt-4 max-w-md print:hidden">
              <PainelEntrar onEntrou={aposEntrar} onFechar={() => setPainelEntrar(false)} />
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {aba === "calculadora" && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div className="print:hidden">
              <FormularioCalculo form={formEfetivo} setForm={setForm} />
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
            onAtualizar={() => {
              // handler de evento: setState síncrono aqui é normal
              setAtualizando(true);
              buscarIndices(true)
                .then(aplicarIndices, falhaIndices)
                .finally(() => setAtualizando(false));
            }}
          />
        )}

        {aba === "salvos" && (
          <CalculosSalvos
            versao={versaoSalvos}
            sessao={sessao}
            onEntrou={aposEntrar}
            onExpirou={sessaoExpirada}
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
