import { describe, expect, it } from "vitest";
import { formInicial, formParaEntrada, itemVazio } from "./form";

function formBase() {
  return formInicial();
}

describe("formParaEntrada", () => {
  it("converte o formulário inicial em entrada válida", () => {
    const f = formBase();
    f.dataFinal = "2026-12-18";
    const { entrada, erro } = formParaEntrada(f);
    expect(erro).toBeUndefined();
    expect(entrada).toBeDefined();
    // "10.000,00" → 10000
    expect(entrada?.parcelas[0].valor).toBe(10000);
    expect(entrada?.parcelas[0].data).toBe("2023-01-10");
    expect(entrada?.modo).toBe("automatico");
    // taxa padrão convertida de "1,00"
    expect(entrada?.jurosConv.taxaMensal).toBe(1);
  });

  it("exige valor maior que zero", () => {
    const f = formBase();
    f.dataFinal = "2026-12-18";
    f.parcelas = [{ id: "x", descricao: "Principal", valor: "abc", data: "2026-01-01" }];
    const { erro } = formParaEntrada(f);
    expect(erro).toContain("valor maior que zero");
  });

  it("exige data nos itens preenchidos", () => {
    const f = formBase();
    f.dataFinal = "2026-12-18";
    f.parcelas = [{ id: "x", descricao: "Principal", valor: "100,00", data: "" }];
    const { erro } = formParaEntrada(f);
    expect(erro).toContain("Informe a data");
  });

  it("exige data final", () => {
    const f = formBase();
    f.dataFinal = "";
    const { erro } = formParaEntrada(f);
    expect(erro).toBe("Informe a data final do cálculo.");
  });

  it("rejeita data de início dos juros posterior à data final", () => {
    const f = formBase();
    f.dataFinal = "2026-01-10";
    f.dataJuros = "2026-02-01";
    const { erro } = formParaEntrada(f);
    expect(erro).toContain("posterior à data final");
  });

  it("rejeita data de juros malformada", () => {
    const f = formBase();
    f.dataFinal = "2026-12-18";
    f.dataJuros = "01/01/2026";
    const { erro } = formParaEntrada(f);
    expect(erro).toBe("Data de início dos juros inválida.");
  });

  it("modo convencionado com taxa vazia vira NaN (bloqueado depois pelo motor)", () => {
    const f = formBase();
    f.dataFinal = "2026-12-18";
    f.modo = "convencionado";
    f.convTaxa = "";
    const { entrada, erro } = formParaEntrada(f);
    expect(erro).toBeUndefined();
    expect(Number.isNaN(entrada?.jurosConv.taxaMensal)).toBe(true);
  });

  it("honorários fixos exigem valor", () => {
    const f = formBase();
    f.dataFinal = "2026-12-18";
    f.honTipo = "fixo";
    f.honFixoValor = "";
    const { erro } = formParaEntrada(f);
    expect(erro).toBe("Informe o valor dos honorários fixos.");
  });

  it("descarta linhas totalmente vazias", () => {
    const f = formBase();
    f.dataFinal = "2026-12-18";
    f.parcelas = [
      { id: "a", descricao: "Principal", valor: "1.000,00", data: "2026-01-01" },
      { id: "b", descricao: "", valor: "", data: "" },
    ];
    const { entrada } = formParaEntrada(f);
    expect(entrada?.parcelas).toHaveLength(1);
  });
});

describe("itemVazio", () => {
  it("gera ids únicos", () => {
    const a = itemVazio("X");
    const b = itemVazio("Y");
    expect(a.id).not.toBe(b.id);
    expect(a.descricao).toBe("X");
    expect(a.valor).toBe("");
  });
});
