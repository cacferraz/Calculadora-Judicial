import {
  type BaseHonorarios,
  type Entrada,
  type Item,
  type Modo,
  type TipoJuros,
  dataValida,
  hojeISO,
  parseBR,
} from "./calc";

export interface ItemForm {
  id: string;
  descricao: string;
  valor: string;
  data: string;
}

export interface FormState {
  titulo: string;
  processo: string;
  modo: Modo;
  parcelas: ItemForm[];
  dataJuros: string;
  dataFinal: string;
  convTaxa: string;
  convTipo: TipoJuros;
  multaConvAtiva: boolean;
  multaConvPct: string;
  multaConvBase: "principal" | "atualizado";
  despesas: ItemForm[];
  honTipo: "nenhum" | "percentual" | "fixo";
  honPct: string;
  honBase: BaseHonorarios;
  honFixoValor: string;
  honFixoData: string;
  cumprAtivo: boolean;
  cumprMultaPct: string;
  cumprHonPct: string;
  cumprIncluirHonCustas: boolean;
  cumprPagParcial: string;
}

let contador = 0;
export function novoId(): string {
  contador += 1;
  return `i${Date.now().toString(36)}${contador}`;
}

export function itemVazio(descricao = ""): ItemForm {
  return { id: novoId(), descricao, valor: "", data: "" };
}

export function formInicial(): FormState {
  return {
    titulo: "",
    processo: "",
    modo: "automatico",
    parcelas: [{ id: novoId(), descricao: "Principal", valor: "10.000,00", data: "2023-01-10" }],
    dataJuros: "",
    dataFinal: "",
    convTaxa: "1,00",
    convTipo: "simples",
    multaConvAtiva: false,
    multaConvPct: "2,00",
    multaConvBase: "principal",
    despesas: [],
    honTipo: "percentual",
    honPct: "10,00",
    honBase: "atualizado",
    honFixoValor: "",
    honFixoData: "",
    cumprAtivo: false,
    cumprMultaPct: "10,00",
    cumprHonPct: "10,00",
    cumprIncluirHonCustas: true,
    cumprPagParcial: "",
  };
}

export function hojeNoForm(): string {
  return hojeISO();
}

/** Converte o estado textual do formulário na entrada numérica do motor de cálculo. */
export function formParaEntrada(f: FormState): { entrada?: Entrada; erro?: string } {
  const itens = (lista: ItemForm[]): Item[] =>
    lista
      .filter((i) => i.valor.trim() !== "" || i.data !== "")
      .map((i) => ({ descricao: i.descricao.trim(), valor: parseBR(i.valor), data: i.data }));

  const parcelas = itens(f.parcelas);
  const despesas = itens(f.despesas);
  for (const it of [...parcelas, ...despesas]) {
    if (!(it.valor > 0)) return { erro: `Informe um valor maior que zero em “${it.descricao || "item sem descrição"}”.` };
    if (!it.data) return { erro: `Informe a data de “${it.descricao || "item sem descrição"}”.` };
  }
  if (!f.dataFinal) return { erro: "Informe a data final do cálculo." };
  if (f.dataJuros && !dataValida(f.dataJuros)) return { erro: "Data de início dos juros inválida." };
  if (f.dataJuros && f.dataJuros > f.dataFinal)
    return {
      erro: `A data de início dos juros (${f.dataJuros.split("-").reverse().join("/")}) é posterior à data final do cálculo.`,
    };

  const num = (s: string, padrao = 0) => {
    const n = parseBR(s);
    return Number.isFinite(n) ? n : padrao;
  };

  let honorarios: Entrada["honorarios"] = { tipo: "nenhum" };
  if (f.honTipo === "percentual") {
    honorarios = { tipo: "percentual", percentual: num(f.honPct), base: f.honBase };
  } else if (f.honTipo === "fixo") {
    const v = num(f.honFixoValor);
    if (!(v > 0)) return { erro: "Informe o valor dos honorários fixos." };
    honorarios = { tipo: "fixo", valor: v, data: f.honFixoData };
  }

  return {
    entrada: {
      modo: f.modo,
      parcelas,
      dataJuros: f.dataJuros || null,
      dataFinal: f.dataFinal,
      jurosConv: { taxaMensal: num(f.convTaxa, NaN), tipo: f.convTipo },
      multaConv: f.multaConvAtiva ? { percentual: num(f.multaConvPct), base: f.multaConvBase } : null,
      despesas,
      honorarios,
      cumprimento: {
        ativo: f.cumprAtivo,
        multaPct: num(f.cumprMultaPct),
        honorariosPct: num(f.cumprHonPct),
        incluirHonorariosECustas: f.cumprIncluirHonCustas,
        pagamentoParcial: num(f.cumprPagParcial),
      },
    },
  };
}
