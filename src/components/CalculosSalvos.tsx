"use client";

import { useCallback, useEffect, useState } from "react";
import { brl } from "@/lib/calc";
import type { FormState } from "@/lib/form";
import { Aviso } from "./ui";

interface Resumo {
  id: number;
  titulo: string;
  processo: string;
  criadoEm: string;
  resumo: { total?: number; dataFinal?: string };
}

export default function CalculosSalvos({
  versao,
  onAbrir,
}: {
  versao: number;
  onAbrir: (f: FormState) => void;
}) {
  const [lista, setLista] = useState<Resumo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const r = await fetch("/api/calculos", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setLista(j.calculos);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao carregar.");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar, versao]);

  const abrir = async (id: number) => {
    const r = await fetch(`/api/calculos/${id}`);
    const j = await r.json();
    if (r.ok) onAbrir(j.entrada as FormState);
    else setErro(j.error ?? "Falha ao abrir.");
  };

  const excluir = async (id: number) => {
    if (!confirm("Excluir este cálculo salvo?")) return;
    await fetch(`/api/calculos/${id}`, { method: "DELETE" });
    void carregar();
  };

  if (erro) return <Aviso tipo="erro">{erro}</Aviso>;
  if (!lista) return <p className="text-sm text-slate-500">Carregando…</p>;
  if (lista.length === 0)
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
        Nenhum cálculo salvo ainda. Use o botão <strong>Salvar cálculo</strong> na aba Calculadora.
      </div>
    );

  return (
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
              onClick={() => abrir(c.id)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              Abrir
            </button>
            <button
              onClick={() => excluir(c.id)}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              Excluir
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
