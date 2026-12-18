"use client";

import type { Dispatch, SetStateAction } from "react";
import type { BaseHonorarios, Modo } from "@/lib/calc";
import { type FormState, type ItemForm, itemVazio } from "@/lib/form";
import { Card, Field, MoneyInput, Switch, inputCls } from "./ui";

const MODOS: { id: Modo; titulo: string; desc: string; tag?: string }[] = [
  {
    id: "automatico",
    titulo: "Jurisprudência do STJ (recomendado)",
    desc: "Selic até 29/08/2024 (Tema 1.368, sem cumular com correção). A partir de 30/08/2024: IPCA + juros pela taxa legal (Selic − IPCA-15, juros simples, piso zero).",
    tag: "Lei 14.905/2024",
  },
  {
    id: "selic",
    titulo: "Somente Selic",
    desc: "Selic acumulada em todo o período, sem cumulação com outro índice (art. 406 do CC, redação anterior).",
  },
  {
    id: "ipca_legal",
    titulo: "IPCA + taxa legal em todo o período",
    desc: "Aplica o regime da Lei 14.905/2024 (art. 389, p. único, e art. 406, §§ 1º a 3º) a todo o período calculado.",
  },
  {
    id: "convencionado",
    titulo: "IPCA + juros convencionados",
    desc: "Índice supletivo do art. 389 (IPCA) e juros em taxa convencionada entre as partes ou fixada em título.",
  },
];

interface Props {
  form: FormState;
  setForm: Dispatch<SetStateAction<FormState>>;
}

export default function FormularioCalculo({ form, setForm }: Props) {
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const editarItem = (campo: "parcelas" | "despesas", id: string, patch: Partial<ItemForm>) =>
    setForm((f) => ({ ...f, [campo]: f[campo].map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const removerItem = (campo: "parcelas" | "despesas", id: string) =>
    setForm((f) => ({ ...f, [campo]: f[campo].filter((i) => i.id !== id) }));
  const adicionarItem = (campo: "parcelas" | "despesas", descricao: string) =>
    setForm((f) => ({ ...f, [campo]: [...f[campo], itemVazio(descricao)] }));

  const renderLista = ({
    campo,
    vazio,
    novaDesc,
    podeRemoverTodos,
    rotuloAdd,
  }: {
    campo: "parcelas" | "despesas";
    vazio?: string;
    novaDesc: string;
    podeRemoverTodos: boolean;
    rotuloAdd: string;
  }) => (
    <div className="space-y-3">
      {form[campo].length === 0 && vazio && <p className="text-xs text-slate-500">{vazio}</p>}
      {form[campo].map((it, idx) => (
        <div key={it.id} className="grid grid-cols-12 gap-2 rounded-xl bg-slate-50 p-3">
          <Field label="Descrição" className="col-span-12 sm:col-span-5">
            <input
              className={inputCls}
              value={it.descricao}
              placeholder={campo === "parcelas" ? "Ex.: Principal, dano material…" : "Ex.: Custas iniciais, perícia…"}
              onChange={(e) => editarItem(campo, it.id, { descricao: e.target.value })}
            />
          </Field>
          <Field label="Valor" className="col-span-6 sm:col-span-3">
            <MoneyInput value={it.valor} onChange={(v) => editarItem(campo, it.id, { valor: v })} />
          </Field>
          <Field label="Data-base" className="col-span-6 sm:col-span-3">
            <input
              type="date"
              className={inputCls}
              value={it.data}
              onChange={(e) => editarItem(campo, it.id, { data: e.target.value })}
            />
          </Field>
          <div className="col-span-12 flex items-end justify-end sm:col-span-1">
            {(podeRemoverTodos || idx > 0) && (
              <button
                type="button"
                onClick={() => removerItem(campo, it.id)}
                className="rounded-lg px-2 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                aria-label="Remover item"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => adicionarItem(campo, novaDesc)}
        className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
      >
        + {rotuloAdd}
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      <Card title="Identificação" subtitle="Opcional — aparece no relatório impresso e no cálculo salvo.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Título do cálculo">
            <input
              className={inputCls}
              value={form.titulo}
              placeholder="Ex.: Ação de cobrança – Fulano x Beltrano"
              onChange={(e) => set("titulo", e.target.value)}
            />
          </Field>
          <Field label="Nº do processo">
            <input
              className={inputCls}
              value={form.processo}
              placeholder="0000000-00.0000.0.00.0000"
              onChange={(e) => set("processo", e.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card
        step={1}
        title="Valor da causa / débito principal"
        subtitle="Inclua o principal e, se houver, as perdas e danos (danos emergentes, lucros cessantes) como valores distintos, cada qual com sua data-base."
      >
        {renderLista({
          campo: "parcelas",
          novaDesc: "Perdas e danos",
          podeRemoverTodos: false,
          rotuloAdd: "Adicionar valor (ex.: perdas e danos)",
        })}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Data final do cálculo" hint="Data de referência do débito (em geral, a data de hoje). A contagem inclui o dia da data-base e não inclui o dia final — o memorial mostra os períodos exatos.">
            <input
              type="date"
              className={inputCls}
              value={form.dataFinal}
              onChange={(e) => set("dataFinal", e.target.value)}
            />
          </Field>
          <Field
            label="Início dos juros de mora (opcional)"
            hint="Ex.: data da citação (art. 405 do CC) ou do evento danoso. Em branco = mesma data-base de cada valor. Antes dessa data só há correção monetária (IPCA)."
          >
            <input
              type="date"
              className={inputCls}
              value={form.dataJuros}
              onChange={(e) => set("dataJuros", e.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card
        step={2}
        title="Critério de juros e correção monetária"
        subtitle="Art. 389, p. único, e art. 406 do Código Civil (redação da Lei 14.905/2024)."
      >
        <div className="space-y-2">
          {MODOS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => set("modo", m.id)}
              className={`w-full rounded-xl border p-3 text-left transition ${
                form.modo === m.id
                  ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500"
                  : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                    form.modo === m.id ? "border-indigo-600" : "border-slate-400"
                  }`}
                >
                  {form.modo === m.id && <span className="h-2 w-2 rounded-full bg-indigo-600" />}
                </span>
                <span className="text-sm font-semibold text-slate-900">{m.titulo}</span>
                {m.tag && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    {m.tag}
                  </span>
                )}
              </span>
              <span className="mt-1 block pl-6 text-xs leading-relaxed text-slate-600">{m.desc}</span>
            </button>
          ))}
        </div>
        {form.modo === "convencionado" && (
          <div className="mt-3 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
            <Field label="Taxa de juros convencionada (ao mês)">
              <MoneyInput prefix="" suffix="%" value={form.convTaxa} onChange={(v) => set("convTaxa", v)} />
            </Field>
            <Field label="Regime de capitalização">
              <select
                className={inputCls}
                value={form.convTipo}
                onChange={(e) => set("convTipo", e.target.value as FormState["convTipo"])}
              >
                <option value="simples">Juros simples</option>
                <option value="compostos">Juros compostos</option>
              </select>
            </Field>
          </div>
        )}
      </Card>

      <Card
        step={3}
        title="Pena convencional (cláusula penal)"
        subtitle="Art. 389 e 404 do CC: as perdas e danos são pagas com atualização, juros, custas e honorários, sem prejuízo da pena convencional."
      >
        <Switch
          checked={form.multaConvAtiva}
          onChange={(v) => set("multaConvAtiva", v)}
          label="Incluir multa contratual / pena convencional"
        />
        {form.multaConvAtiva && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Percentual">
              <MoneyInput prefix="" suffix="%" value={form.multaConvPct} onChange={(v) => set("multaConvPct", v)} />
            </Field>
            <Field label="Incide sobre">
              <select
                className={inputCls}
                value={form.multaConvBase}
                onChange={(e) => set("multaConvBase", e.target.value as FormState["multaConvBase"])}
              >
                <option value="principal">Valor principal (nominal)</option>
                <option value="atualizado">Valor atualizado do débito</option>
              </select>
            </Field>
          </div>
        )}
      </Card>

      <Card
        step={4}
        title="Custas e despesas processuais"
        subtitle="Atualizadas monetariamente pelo IPCA desde o desembolso (sem juros)."
      >
        {renderLista({
          campo: "despesas",
          vazio: "Nenhuma despesa lançada.",
          novaDesc: "Custas",
          podeRemoverTodos: true,
          rotuloAdd: "Adicionar custa / despesa",
        })}
      </Card>

      <Card
        step={5}
        title="Honorários advocatícios"
        subtitle="Art. 389 e 395 do CC; art. 85 do CPC. Calcule por percentual ou valor fixado (equidade / valor certo)."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ["nenhum", "Não incluir"],
              ["percentual", "Percentual"],
              ["fixo", "Valor fixo"],
            ] as const
          ).map(([id, rotulo]) => (
            <button
              key={id}
              type="button"
              onClick={() => set("honTipo", id)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                form.honTipo === id
                  ? "border-indigo-500 bg-indigo-50 text-indigo-900"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        {form.honTipo === "percentual" && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Percentual (art. 85, § 2º, CPC: 10% a 20%)">
              <MoneyInput prefix="" suffix="%" value={form.honPct} onChange={(v) => set("honPct", v)} />
            </Field>
            <Field label="Base de cálculo">
              <select
                className={inputCls}
                value={form.honBase}
                onChange={(e) => set("honBase", e.target.value as BaseHonorarios)}
              >
                <option value="atualizado">Valor atualizado do débito (principal + correção + juros)</option>
                <option value="corrigido">Valor corrigido monetariamente (sem juros)</option>
                <option value="nominal">Valor nominal da causa</option>
              </select>
            </Field>
          </div>
        )}
        {form.honTipo === "fixo" && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Valor fixado">
              <MoneyInput value={form.honFixoValor} onChange={(v) => set("honFixoValor", v)} />
            </Field>
            <Field label="Data do arbitramento" hint="Corrigido pelo IPCA desde essa data.">
              <input
                type="date"
                className={inputCls}
                value={form.honFixoData}
                onChange={(e) => set("honFixoData", e.target.value)}
              />
            </Field>
          </div>
        )}
      </Card>

      <Card
        step={6}
        title="Cumprimento de sentença — art. 523, § 1º, do CPC"
        subtitle="Não efetuado o pagamento voluntário no prazo de 15 dias, o débito é acrescido de multa de 10% e de honorários de advogado de 10%."
      >
        <Switch
          checked={form.cumprAtivo}
          onChange={(v) => set("cumprAtivo", v)}
          label="Aplicar penalidades do art. 523, § 1º (não pagamento no prazo)"
          description="Multa e honorários incidem sobre o débito atualizado até a data final do cálculo."
        />
        {form.cumprAtivo && (
          <div className="mt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Multa (art. 523, § 1º)">
                <MoneyInput prefix="" suffix="%" value={form.cumprMultaPct} onChange={(v) => set("cumprMultaPct", v)} />
              </Field>
              <Field label="Honorários da fase de cumprimento">
                <MoneyInput prefix="" suffix="%" value={form.cumprHonPct} onChange={(v) => set("cumprHonPct", v)} />
              </Field>
            </div>
            <Field
              label="Pagamento parcial já efetuado (art. 523, § 2º)"
              hint="Em pagamento parcial no prazo, multa e honorários incidem apenas sobre o restante."
            >
              <MoneyInput value={form.cumprPagParcial} onChange={(v) => set("cumprPagParcial", v)} />
            </Field>
            <Switch
              checked={form.cumprIncluirHonCustas}
              onChange={(v) => set("cumprIncluirHonCustas", v)}
              label="Incluir honorários de sucumbência e custas na base da multa"
              description="Desmarque para limitar a base ao débito atualizado (principal, correção, juros e pena convencional)."
            />
          </div>
        )}
      </Card>
    </div>
  );
}
