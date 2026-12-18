"use client";

import { useCallback, useEffect, useState } from "react";
import { brl } from "@/lib/calc";
import type { FormState } from "@/lib/form";
import { FormStateSchema } from "@/lib/schema";
import { type EstadoSessao, PainelEntrar } from "./Acesso";
import { Aviso } from "./ui";

interface Resumo {
  id: number;
  titulo: string;
  processo: string;
  criadoEm: string;
  resumo: { total?: number; dataFinal?: string };
}

/** Quantidade de itens por página — o GET suporta limit/offset. */
const PASSO = 100;

export default function CalculosSalvos({
  versao,
  sessao,
  onEntrou,
  onExpirou,
  onAbrir,
}: {
  versao: number;
  sessao: EstadoSessao;
  onEntrou: () => void;
  onExpirou: () => void;
  onAbrir: (f: FormState) => void;
}) {
  const [lista, setLista] = useState<Resumo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [limite, setLimite] = useState(PASSO);
  const [recarga, setRecarga] = useState(0);

  // `buscar` apenas retorna os dados; o setState acontece só nos callbacks
  // assíncronos do efeito (padrão aceito pela regra set-state-in-effect).
  const buscar = useCallback(async (l: number): Promise<Resumo[]> => {
    const r = await fetch(`/api/calculos?limit=${l}`, { cache: "no-store" });
    if (r.status === 401) throw new Error("__401__");
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "Falha ao carregar.");
    return j.calculos as Resumo[];
  }, []);

  useEffect(() => {
    if (sessao !== "com") return; // sem sessão não busca (evita 401 e protege dados)
    let ativo = true;
    buscar(limite)
      .then(
        (c) => {
          if (ativo) {
            setLista(c);
            setErro(null);
          }
        },
        (e) => {
          if (!ativo) return;
          if (e instanceof Error && e.message === "__401__") onExpirou();
          else setErro(e instanceof Error ? e.message : "Falha ao carregar.");
        },
      );
    return () => {
      ativo = false;
    };
  }, [buscar, limite, versao, recarga, sessao, onExpirou]);

  const abrir = async (id: number) => {
    try {
      const r = await fetch(`/api/calculos/${id}`);
      if (r.status === 401) {
        onExpirou();
        return;
      }
      const j = await r.json();
      if (!r.ok) {
        setErro(j.error ?? "Falha ao abrir.");
        return;
      }
      // Valida antes de usar: registro antigo/corrompido não deve
      // derrubar a UI (antes havia um cast `as FormState` às cegas).
      const parsed = FormStateSchema.safeParse(j.entrada);
      if (!parsed.success) {
        setErro("Este cálculo salvo está em um formato inválido e não pode ser aberto.");
        return;
      }
      setErro(null);
      onAbrir(parsed.data as FormState);
    } catch {
      setErro("Falha ao abrir o cálculo.");
    }
  };

  const excluir = async (id: number) => {
    if (!confirm("Excluir este cálculo salvo?")) return;
    try {
      const r = await fetch(`/api/calculos/${id}`, { method: "DELETE" });
      if (r.status === 401) {
        onExpirou();
        return;
      }
      if (!r.ok) {
        const j = await r.json().catch(() => null);
        setErro(j?.error ?? "Falha ao excluir o cálculo.");
        return;
      }
      setErro(null);
      setRecarga((n) => n + 1);
    } catch {
      setErro("Falha ao excluir o cálculo.");
    }
  };

  if (sessao === "verificando") return <p className="text-sm text-slate-500">Carregando…</p>;

  if (sessao === "nao-configurado")
    return (
      <Aviso tipo="warn">
        Cálculos salvos estão desativados nesta instância: defina <code>AUTH_PASSWORD</code> no arquivo{" "}
        <code>.env</code> (veja o README) e reinicie o servidor.
      </Aviso>
    );

  if (sessao === "sem")
    return (
      <PainelEntrar
        onEntrou={onEntrou}
        titulo="Cálculos salvos"
        descricao="Entre com a senha desta instância para ver, abrir e excluir os cálculos salvos."
      />
    );

  if (!lista)
    return erro ? (
      <Aviso tipo="erro">{erro}</Aviso>
    ) : (
      <p className="text-sm text-slate-500">Carregando…</p>
    );
  if (lista.length === 0)
    return (
      <div className="space-y-3">
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Nenhum cálculo salvo ainda. Use o botão <strong>Salvar cálculo</strong> na aba Calculadora.
        </div>
      </div>
    );

  return (
    <div className="space-y-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <ul className="space-y-3">
        {lista.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900">{c.titulo}</div>
              <div className="text-xs text-slate-500">
                {c.processo && <>Proc. {c.processo} · </>}
                salvo em {new Date(c.criadoEm).toLocaleString("pt-BR")}
              </div>
            </div>
            <div className="flex items-center gap-3">
              {typeof c.resumo.total === "number" && (
                <span className="text-sm font-semibold tabular-nums text-slate-900">{brl(c.resumo.total)}</span>
              )}
              <button
                onClick={() => void abrir(c.id)}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Abrir
              </button>
              <button
                onClick={() => void excluir(c.id)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                Excluir
              </button>
            </div>
          </li>
        ))}
      </ul>
      {lista.length >= limite && (
        <div className="text-center">
          <button
            onClick={() => setLimite((l) => l + PASSO)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Carregar mais
          </button>
        </div>
      )}
    </div>
  );
}
