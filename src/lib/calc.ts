/**
 * Motor de cálculo de atualização de valores de causas judiciais.
 *
 * Regras implementadas (CC arts. 389, 395, 404, 406; Lei 14.905/2024;
 * Res. CMN 5.171/2024; Tema 1.368/STJ; CPC art. 523 §1º):
 *  - Até 29/08/2024: Selic (juros de mora do art. 406 antes da Lei 14.905), sem cumular com correção.
 *  - A partir de 30/08/2024: IPCA (correção monetária) + juros pela taxa legal
 *    (Selic do mês anterior − IPCA-15 do mês anterior, juros simples, piso zero).
 *  - Pro rata die nos meses incompletos.
 */

export type Modo = "automatico" | "selic" | "ipca_legal" | "convencionado";
export type BaseHonorarios = "atualizado" | "corrigido" | "nominal";
export type TipoJuros = "simples" | "compostos";

export type SerieMensal = Record<string, number>; // "YYYY-MM" -> % no mês
export interface Indices {
  selic: SerieMensal;
  ipca: SerieMensal;
  ipca15: SerieMensal;
}

export interface Item {
  descricao: string;
  valor: number;
  data: string; // ISO yyyy-mm-dd
}

export type ConfigHonorarios =
  | { tipo: "nenhum" }
  | { tipo: "percentual"; percentual: number; base: BaseHonorarios }
  | { tipo: "fixo"; valor: number; data: string };

export interface Entrada {
  modo: Modo;
  parcelas: Item[];
  dataJuros: string | null;
  dataFinal: string;
  jurosConv: { taxaMensal: number; tipo: TipoJuros };
  multaConv: { percentual: number; base: "principal" | "atualizado" } | null;
  despesas: Item[];
  honorarios: ConfigHonorarios;
  cumprimento: {
    ativo: boolean;
    multaPct: number;
    honorariosPct: number;
    incluirHonorariosECustas: boolean;
    pagamentoParcial: number;
  };
}

export type Regra = "selic" | "ipca" | "ipca_legal" | "ipca_conv";

export interface LinhaMemorial {
  inicio: string;
  fim: string; // inclusive
  mes: string;
  dias: number;
  fracao: number;
  regra: Regra;
  indice: number | null; // % mensal do índice de correção (IPCA ou Selic)
  taxaJuros: number | null; // % a.m. (taxa legal ou convencionada)
  correcao: number; // R$ acrescidos por correção/Selic no período
  juros: number; // R$ de juros no período
  capital: number; // capital ao final do período
  jurosAcum: number;
  total: number;
}

export interface ResultadoAtualizacao {
  valorOriginal: number;
  correcao: number;
  selic: number;
  juros: number;
  total: number;
  linhas: LinhaMemorial[];
}

export const TRANSICAO_LEI_14905 = "2024-08-30";
export const INICIO_SERIES = "1994-07-01";

/* ----------------------------- datas ----------------------------- */

const MS_DIA = 86_400_000;

export function diaNum(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / MS_DIA;
}
function partes(n: number) {
  const dt = new Date(n * MS_DIA);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}
function isoDeNum(n: number): string {
  const { y, m, d } = partes(n);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function diasNoMes(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export function chaveMes(y: number, m: number): string {
  return `${y}-${String(m).padStart(2, "0")}`;
}
export function mesAnterior(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return m === 1 ? chaveMes(y - 1, 12) : chaveMes(y, m - 1);
}
export function dataValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  if (y < 1900 || y > 2200) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
/** Data de hoje (yyyy-mm-dd) no fuso de Brasília. */
export function hojeISO(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/* --------------------------- formatação --------------------------- */

export function brl(n: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);
}
export function pct(n: number | null | undefined, casas = 2): string {
  if (n == null) return "—";
  return (
    new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas,
    }).format(n) + "%"
  );
}
export function dataBR(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
export function mesBR(key: string): string {
  const [y, m] = key.split("-");
  return `${m}/${y}`;
}
/** Converte texto em pt-BR ("1.234,56") para número. */
export function parseBR(s: string): number {
  const t = (s ?? "").trim().replace(/[^\d.,-]/g, "");
  if (!t) return NaN;
  let norm: string;
  if (t.includes(",")) {
    norm = t.replace(/\./g, "").replace(",", ".");
  } else {
    const dots = (t.match(/\./g) ?? []).length;
    if (dots === 1 && /\.\d{1,2}$/.test(t)) norm = t;
    else norm = t.replace(/\./g, "");
  }
  const n = Number(norm);
  return Number.isFinite(n) ? n : NaN;
}

const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;

/* ----------------------------- índices ----------------------------- */

/**
 * A Selic do mês corrente ainda não está fechada (a série do BCB traz o acumulado
 * parcial), então é descartada para evitar aplicar um valor incompleto.
 */
export function normalizarIndices(ind: Indices, hoje: string = hojeISO()): Indices {
  const atual = hoje.slice(0, 7);
  const selic: SerieMensal = {};
  for (const [k, v] of Object.entries(ind.selic)) if (k < atual) selic[k] = v;
  return { selic, ipca: ind.ipca, ipca15: ind.ipca15 };
}

/** Taxa legal (Res. CMN 5.171/2024) aplicável ao mês `key`: Selic(m−1) − IPCA-15(m−1), mínimo 0. */
export function taxaLegalDoMes(ind: Indices, key: string): number | null {
  const prev = mesAnterior(key);
  const s = ind.selic[prev];
  const i = ind.ipca15[prev];
  if (s == null || i == null) return null;
  return Math.max(0, r2c(s - i));
}
const r2c = (x: number) => Math.round(x * 10000) / 10000;

export function serieTaxaLegal(ind: Indices): SerieMensal {
  const out: SerieMensal = {};
  const keys = new Set<string>();
  for (const k of Object.keys(ind.selic)) {
    const [y, m] = k.split("-").map(Number);
    keys.add(m === 12 ? chaveMes(y + 1, 1) : chaveMes(y, m + 1));
  }
  for (const k of [...keys].sort()) {
    const t = taxaLegalDoMes(ind, k);
    if (t != null) out[k] = t;
  }
  return out;
}

/* ------------------------ atualização de um valor ------------------------ */

interface ParamsAtualizacao {
  valor: number;
  data: string;
  dataFinal: string;
  dataJuros: string | null;
  modo: Modo;
  jurosConv: { taxaMensal: number; tipo: TipoJuros };
  somenteCorrecao?: boolean;
}

export function atualizarValor(
  p: ParamsAtualizacao,
  ind: Indices,
  avisos: Set<string>,
): ResultadoAtualizacao {
  const ini = diaNum(p.data);
  const fim = diaNum(p.dataFinal);
  const linhas: LinhaMemorial[] = [];
  let capital = p.valor;
  let correcao = 0;
  let selicAc = 0;
  let juros = 0;

  if (fim > ini) {
    const jIni = p.somenteCorrecao
      ? Number.POSITIVE_INFINITY
      : Math.max(ini, p.dataJuros ? diaNum(p.dataJuros) : ini);
    const trans = diaNum(TRANSICAO_LEI_14905);

    const cortes = new Set<number>([ini, fim]);
    let { y, m } = partes(ini);
    for (;;) {
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      const n = Date.UTC(y, m - 1, 1) / MS_DIA;
      if (n >= fim) break;
      cortes.add(n);
    }
    if (trans > ini && trans < fim) cortes.add(trans);
    if (jIni > ini && jIni < fim) cortes.add(jIni);
    const pts = [...cortes].sort((a, b) => a - b);

    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k];
      const b = pts[k + 1];
      const { y: py, m: pm } = partes(a);
      const key = chaveMes(py, pm);
      const dias = b - a;
      const f = dias / diasNoMes(py, pm);

      let regra: Regra;
      if (a < jIni) regra = "ipca";
      else if (p.modo === "selic") regra = "selic";
      else if (p.modo === "automatico") regra = a < trans ? "selic" : "ipca_legal";
      else if (p.modo === "ipca_legal") regra = "ipca_legal";
      else regra = "ipca_conv";

      let indice: number | null = null;
      let taxa: number | null = null;
      let deltaCorr = 0;
      let jurosP = 0;

      if (regra === "selic") {
        const s = ind.selic[key];
        if (s == null) {
          avisos.add(`Selic de ${mesBR(key)} ainda não divulgada/fechada: índice não aplicado nesse período.`);
        } else {
          indice = s;
          const novo = capital * Math.pow(1 + s / 100, f);
          deltaCorr = novo - capital;
          selicAc += deltaCorr;
          capital = novo;
        }
      } else {
        if (regra === "ipca_legal") {
          const t = taxaLegalDoMes(ind, key);
          if (t == null) {
            avisos.add(
              `Taxa legal de ${mesBR(key)} indisponível (falta Selic ou IPCA-15 de ${mesBR(mesAnterior(key))}): juros não aplicados nesse período.`,
            );
            taxa = 0;
          } else taxa = t;
          jurosP = (capital * taxa * f) / 100;
        } else if (regra === "ipca_conv") {
          const r = p.jurosConv.taxaMensal;
          taxa = r;
          jurosP =
            p.jurosConv.tipo === "simples"
              ? (capital * r * f) / 100
              : (capital + juros) * (Math.pow(1 + r / 100, f) - 1);
        }
        juros += jurosP;

        const i = ind.ipca[key];
        if (i == null) {
          avisos.add(`IPCA de ${mesBR(key)} ainda não divulgado: correção não aplicada nesse período.`);
        } else {
          indice = i;
          const novo = capital * Math.pow(1 + i / 100, f);
          deltaCorr = novo - capital;
          correcao += deltaCorr;
          capital = novo;
        }
      }

      linhas.push({
        inicio: isoDeNum(a),
        fim: isoDeNum(b - 1),
        mes: key,
        dias,
        fracao: f,
        regra,
        indice,
        taxaJuros: taxa,
        correcao: deltaCorr,
        juros: jurosP,
        capital,
        jurosAcum: juros,
        total: capital + juros,
      });
    }
  }

  return {
    valorOriginal: p.valor,
    correcao,
    selic: selicAc,
    juros,
    total: capital + juros,
    linhas,
  };
}

/* ------------------------------ cálculo geral ------------------------------ */

export interface ParcelaCalculada {
  item: Item;
  res: ResultadoAtualizacao;
}

export interface Totais {
  principal: number;
  correcao: number;
  selic: number;
  juros: number;
  debitoAtualizado: number;
  multaConvencional: number;
  despesas: number;
  honorarios: number;
  honorariosDescricao: string;
  subtotal: number;
  pagamentoParcial: number;
  baseCumprimento: number;
  multa523: number;
  honorarios523: number;
  total: number;
}

export interface Resultado {
  erros: string[];
  avisos: string[];
  parcelas: ParcelaCalculada[];
  despesas: ParcelaCalculada[];
  honorariosFixo: ParcelaCalculada | null;
  totais: Totais;
}

const TOTAIS_VAZIOS: Totais = {
  principal: 0,
  correcao: 0,
  selic: 0,
  juros: 0,
  debitoAtualizado: 0,
  multaConvencional: 0,
  despesas: 0,
  honorarios: 0,
  honorariosDescricao: "",
  subtotal: 0,
  pagamentoParcial: 0,
  baseCumprimento: 0,
  multa523: 0,
  honorarios523: 0,
  total: 0,
};

export const ROTULO_BASE_HON: Record<BaseHonorarios, string> = {
  atualizado: "valor atualizado do débito (com juros)",
  corrigido: "valor corrigido (sem juros)",
  nominal: "valor nominal da causa",
};

export function calcular(e: Entrada, ind: Indices): Resultado {
  const erros: string[] = [];
  const avisos = new Set<string>();
  const vazio = (): Resultado => ({
    erros,
    avisos: [...avisos],
    parcelas: [],
    despesas: [],
    honorariosFixo: null,
    totais: { ...TOTAIS_VAZIOS },
  });

  if (!dataValida(e.dataFinal)) {
    erros.push("Informe uma data final do cálculo válida.");
    return vazio();
  }
  if (e.dataJuros && !dataValida(e.dataJuros)) {
    erros.push("Data de início dos juros inválida.");
  } else if (e.dataJuros && e.dataJuros > e.dataFinal) {
    // Sem esta checagem o cálculo seguiria válido, mas com juros zerados em
    // todos os períodos (silenciosamente) — erro clássico de digitação.
    erros.push(
      `A data de início dos juros (${dataBR(e.dataJuros)}) é posterior à data final do cálculo (${dataBR(e.dataFinal)}).`,
    );
  }
  if (e.parcelas.length === 0) erros.push("Informe ao menos um valor principal.");

  const checar = (it: Item, rotulo: string) => {
    if (!dataValida(it.data)) erros.push(`${rotulo}: data inválida.`);
    else if (it.data > e.dataFinal) erros.push(`${rotulo}: a data (${dataBR(it.data)}) é posterior à data final do cálculo.`);
    else if (it.data < INICIO_SERIES)
      erros.push(`${rotulo}: os índices estão disponíveis a partir de 07/1994.`);
  };
  e.parcelas.forEach((p, i) => checar(p, p.descricao || `Valor principal ${i + 1}`));
  e.despesas.forEach((p, i) => checar(p, p.descricao || `Despesa ${i + 1}`));
  if (e.modo === "convencionado" && !(e.jurosConv.taxaMensal >= 0))
    erros.push("Informe a taxa de juros convencionada.");
  if (e.honorarios.tipo === "fixo") {
    if (!dataValida(e.honorarios.data)) erros.push("Honorários fixos: informe a data de arbitramento.");
    else if (e.honorarios.data > e.dataFinal)
      erros.push("Honorários fixos: a data é posterior à data final do cálculo.");
  }
  if (erros.length) return vazio();

  const dataJuros = e.dataJuros || null;

  const parcelas: ParcelaCalculada[] = e.parcelas.map((item) => ({
    item,
    res: atualizarValor(
      {
        valor: item.valor,
        data: item.data,
        dataFinal: e.dataFinal,
        dataJuros: dataJuros && dataJuros > item.data ? dataJuros : null,
        modo: e.modo,
        jurosConv: e.jurosConv,
      },
      ind,
      avisos,
    ),
  }));

  const despesas: ParcelaCalculada[] = e.despesas.map((item) => ({
    item,
    res: atualizarValor(
      {
        valor: item.valor,
        data: item.data,
        dataFinal: e.dataFinal,
        dataJuros: null,
        modo: e.modo,
        jurosConv: e.jurosConv,
        somenteCorrecao: true,
      },
      ind,
      avisos,
    ),
  }));

  const principal = r2(parcelas.reduce((s, p) => s + p.res.valorOriginal, 0));
  const correcao = r2(parcelas.reduce((s, p) => s + p.res.correcao, 0));
  const selic = r2(parcelas.reduce((s, p) => s + p.res.selic, 0));
  const juros = r2(parcelas.reduce((s, p) => s + p.res.juros, 0));
  const debitoAtualizado = r2(principal + correcao + selic + juros);

  const multaConvencional = e.multaConv
    ? r2(((e.multaConv.base === "principal" ? principal : debitoAtualizado) * e.multaConv.percentual) / 100)
    : 0;

  const totalDespesas = r2(despesas.reduce((s, p) => s + p.res.total, 0));

  let honorarios = 0;
  let honorariosDescricao = "";
  let honorariosFixo: ParcelaCalculada | null = null;
  if (e.honorarios.tipo === "percentual") {
    const h = e.honorarios;
    const base =
      h.base === "atualizado" ? debitoAtualizado : h.base === "corrigido" ? r2(principal + correcao + selic) : principal;
    honorarios = r2((base * h.percentual) / 100);
    honorariosDescricao = `${pct(h.percentual, 2)} sobre o ${ROTULO_BASE_HON[h.base]} (${brl(base)})`;
  } else if (e.honorarios.tipo === "fixo") {
    const h = e.honorarios;
    const item: Item = { descricao: "Honorários fixados em valor certo", valor: h.valor, data: h.data };
    honorariosFixo = {
      item,
      res: atualizarValor(
        {
          valor: h.valor,
          data: h.data,
          dataFinal: e.dataFinal,
          dataJuros: null,
          modo: e.modo,
          jurosConv: e.jurosConv,
          somenteCorrecao: true,
        },
        ind,
        avisos,
      ),
    };
    honorarios = r2(honorariosFixo.res.total);
    honorariosDescricao = `valor fixo de ${brl(h.valor)} (${dataBR(h.data)}) corrigido pelo IPCA`;
  }

  const subtotal = r2(debitoAtualizado + multaConvencional + totalDespesas + honorarios);

  let pagamentoParcial = 0;
  let baseCumprimento = 0;
  let multa523 = 0;
  let honorarios523 = 0;
  if (e.cumprimento.ativo) {
    pagamentoParcial = Math.max(0, r2(e.cumprimento.pagamentoParcial || 0));
    const bruto = e.cumprimento.incluirHonorariosECustas ? subtotal : r2(debitoAtualizado + multaConvencional);
    baseCumprimento = Math.max(0, r2(bruto - pagamentoParcial));
    multa523 = r2((baseCumprimento * e.cumprimento.multaPct) / 100);
    honorarios523 = r2((baseCumprimento * e.cumprimento.honorariosPct) / 100);
  }

  const total = r2(subtotal - pagamentoParcial + multa523 + honorarios523);

  return {
    erros,
    avisos: [...avisos],
    parcelas,
    despesas,
    honorariosFixo,
    totais: {
      principal,
      correcao,
      selic,
      juros,
      debitoAtualizado,
      multaConvencional,
      despesas: totalDespesas,
      honorarios,
      honorariosDescricao,
      subtotal,
      pagamentoParcial,
      baseCumprimento,
      multa523,
      honorarios523,
      total,
    },
  };
}
