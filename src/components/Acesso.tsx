"use client";

import { useState } from "react";
import { Aviso } from "./ui";

/** Estado da sessão de autenticação da instância (`livre` = sem senha configurada, acesso aberto). */
export type EstadoSessao = "verificando" | "livre" | "sem" | "com";

/**
 * Formulário de login (senha da instância). Auto-contido: em caso de sucesso
 * chama `onEntrou`; em caso de falha mostra o erro inline.
 */
export function PainelEntrar({
  onEntrou,
  onFechar,
  titulo = "Entre para continuar",
  descricao = "Salvos, abertura e exclusão de cálculos exigem a senha desta instância.",
}: {
  onEntrou: () => void;
  onFechar?: () => void;
  titulo?: string;
  descricao?: string;
}) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enviando || !senha) return;
    setEnviando(true);
    setErro(null);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha }),
      });
      const j = (await r.json().catch(() => null)) as { error?: string } | null;
      if (!r.ok) {
        setErro(j?.error ?? "Falha ao entrar.");
        return;
      }
      setSenha("");
      onEntrou();
    } catch {
      setErro("Falha de conexão ao tentar entrar.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form
      onSubmit={enviar}
      className="rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-lg"
    >
      <div className="text-sm font-semibold text-slate-900">{titulo}</div>
      {descricao && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{descricao}</p>}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="mb-1 block text-xs font-medium text-slate-700">Senha da instância</span>
          <input
            type="password"
            autoFocus
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </label>
        <button
          type="submit"
          disabled={enviando || !senha}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {enviando ? "Entrando…" : "Entrar"}
        </button>
        {onFechar && (
          <button
            type="button"
            onClick={onFechar}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
        )}
      </div>
      {erro && (
        <div className="mt-3">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
    </form>
  );
}
