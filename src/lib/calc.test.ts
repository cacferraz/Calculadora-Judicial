import { describe, expect, it } from "vitest";
import {
  type Entrada,
  TRANSICAO_LEI_14905,
  calcular,
  dataValida,
  diaNum,
  mesAnterior,
  normalizarIndices,
  parseBR,
  taxaLegalDoMes,
} from "./calc";
import { INDICES_EMBUTIDOS } from "./fallback-indices";

/**
 * Testes de regressão do motor de cálculo.
 *
 * Os valores esperados são constantes literais derivadas à mão das séries
 * embutidas (`src/data/*.json`) — se o motor mudar de fórmula ou de regra,
 * estes testes quebram.
 */

const HOJE = "2026-12-18"; // data fixa usada normalizar as séries nos testes
const ind = normalizarIndices(INDICES_EMBUTIDOS, HOJE);

/** Entrada mínima com defaults seguros. */
function entrada(parcial: Partial<Entrada> = {}): Entrada {
  return {
    modo: "automatico",
    parcelas: [{ descricao: "Principal", valor: 1000, data: "2026-10-01" }],
    dataJuros: null,
    dataFinal: "2026-11-01",
    jurosConv: { taxaMensal: 1, tipo: "simples" },
    multaConv: null,
    despesas: [],
    honorarios: { tipo: "nenhum" },
    cumprimento: {
      ativo: false,
      multaPct: 10,
      honorariosPct: 10,
      incluirHonorariosECustas: true,
      pagamentoParcial: 0,
    },
    ...parcial,
  };
}

const r2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;

describe("utilidades de data e formatação", () => {
  it("dataValida aceita datas reais e rejeita inválidas", () => {
    expect(dataValida("2024-02-29")).toBe(true); // bissexto
    expect(dataValida("2023-02-29")).toBe(false);
    expect(dataValida("2024-13-01")).toBe(false);
    expect(dataValida("24-01-01")).toBe(false);
    expect(dataValida("1899-01-01")).toBe(false);
  });

  it("diaNum conta dias absolutos (sem fuso/DST)", () => {
    expect(diaNum("2024-01-02") - diaNum("2024-01-01")).toBe(1);
    expect(diaNum("2024-03-01") - diaNum("2024-02-01")).toBe(29);
  });

  it("mesAnterior cruza o ano", () => {
    expect(mesAnterior("2025-01")).toBe("2024-12");
    expect(mesAnterior("2025-08")).toBe("2025-07");
  });

  it("parseBR entende pt-BR", () => {
    expect(parseBR("1.234,56")).toBe(1234.56);
    expect(parseBR("10.000")).toBe(10000);
    expect(parseBR("1,5")).toBe(1.5);
    expect(parseBR("1.5")).toBe(1.5);
    expect(parseBR("abc")).toBeNaN();
    expect(parseBR("")).toBeNaN();
    expect(parseBR("1.2.3")).toBe(123); // pontuação não reconhecida é descartada
  });
});

describe("normalizarIndices", () => {
  it("descarta a Selic parcial do mês corrente", () => {
    const n = normalizarIndices(INDICES_EMBUTIDOS, "2026-12-18");
    expect(n.selic["2026-12"]).toBeUndefined(); // 0,61 parcial embutido
    expect(n.selic["2026-11"]).toBe(0.97);
    expect(n.ipca["2026-11"]).toBe(0.36); // IPCA só existe do mês fechado
  });

  it("mantém a Selic do mês corrente quando já passou dele", () => {
    const n = normalizarIndices(INDICES_EMBUTIDOS, "2027-01-05");
    expect(n.selic["2026-12"]).toBe(0.61);
  });
});

describe("taxaLegalDoMes (Res. CMN 5.171/2024)", () => {
  it("é Selic(m−1) − IPCA-15(m−1)", () => {
    // selic[2026-11]=0,97 − ipca15[2026-11]=0,22 = 0,75
    expect(taxaLegalDoMes(ind, "2026-12")).toBe(0.75);
    // selic[2026-09]=1,08 − ipca15[2026-09]=0,70 = 0,38
    expect(taxaLegalDoMes(ind, "2026-10")).toBe(0.38);
  });

  it("tem piso zero quando o resultado é negativo", () => {
    // selic[2025-02]=0,99 − ipca15[2025-02]=1,23 = −0,24 → 0
    expect(taxaLegalDoMes(ind, "2025-03")).toBe(0);
  });

  it("retorna null quando falta dado do mês anterior", () => {
    expect(taxaLegalDoMes(ind, "2027-01")).toBeNull(); // selic 2026-12 removida normalização
  });
});

describe("atualizarValor / calcular — regimes", () => {
  it("mês cheio no regime IPCA + taxa legal: valores exatos", () => {
    const r = calcular(entrada(), ind);
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([]);
    // ipca[2026-10]=0,14 → 1000 × 0,0014 = 1,40
    // taxa legal 2026-10 = 0,38 → 1000 × 0,0038 = 3,80 (sobre o capital inicial)
    expect(r.totais.principal).toBe(1000);
    expect(r.totais.correcao).toBe(1.4);
    expect(r.totais.juros).toBe(3.8);
    expect(r.totais.selic).toBe(0);
    expect(r.totais.debitoAtualizado).toBe(1005.2);
    expect(r.totais.total).toBe(1005.2);
  });

  it("parte em 30/08/2024: Selic até 29/08, depois IPCA + taxa legal", () => {
    const r = calcular(
      entrada({ parcelas: [{ descricao: "P", valor: 10000, data: "2024-08-01" }], dataFinal: "2024-09-01" }),
      ind,
    );
    expect(r.erros).toEqual([]);
    const linhas = r.parcelas[0].res.linhas;
    expect(linhas).toHaveLength(2);

    expect(linhas[0]).toMatchObject({
      inicio: "2024-08-01",
      fim: "2024-08-29",
      regra: "selic",
      dias: 29,
      indice: 0.87, // selic[2024-08]
    });
    expect(linhas[0].fracao).toBeCloseTo(29 / 31, 10);
    expect(linhas[0].correcao).toBeCloseTo(10000 * Math.pow(1.0087, 29 / 31) - 10000, 6);

    expect(linhas[1]).toMatchObject({
      inicio: "2024-08-30",
      fim: "2024-08-31",
      regra: "ipca_legal",
      dias: 2,
    });
    expect(r.totais.selic).toBeGreaterThan(0); // juros embutidos na Selic até 29/08
    // 30–31/08 já no novo regime: taxa legal = selic[24-07]=0,91 − ipca15[24-07]=0,30 = 0,61;
    // juros = capital(10081,36) × 0,61% × 2/31 = 3,97
    expect(r.totais.juros).toBe(3.97);
    expect(TRANSICAO_LEI_14905).toBe("2024-08-30");
  });

  it("modo somente Selic: acumula sem cumular correção", () => {
    const r = calcular(
      entrada({
        modo: "selic",
        parcelas: [{ descricao: "P", valor: 10000, data: "2024-01-01" }],
        dataFinal: "2024-04-01",
      }),
      ind,
    );
    expect(r.erros).toEqual([]);
    // selic[2024-01]=0,97; [2024-02]=0,80; [2024-03]=0,83 — compostos mês cheio
    const esperado = r2(10000 * 1.0097 * 1.008 * 1.0083);
    expect(esperado).toBe(10262.25);
    expect(r.totais.selic).toBe(262.25);
    expect(r.totais.correcao).toBe(0);
    expect(r.totais.juros).toBe(0);
    expect(r.totais.total).toBe(10262.25);
  });

  it("data de início dos juros posterior à transição: IPCA puro antes, Selic não aparece", () => {
    const r = calcular(
      entrada({
        parcelas: [{ descricao: "P", valor: 10000, data: "2024-01-01" }],
        dataJuros: "2024-03-01",
        dataFinal: "2024-04-01",
      }),
      ind,
    );
    expect(r.erros).toEqual([]);
    const linhas = r.parcelas[0].res.linhas;
    expect(linhas.map((l) => l.regra)).toEqual(["ipca", "ipca", "selic"]);
    expect(linhas[0].juros).toBe(0);
    expect(linhas[1].juros).toBe(0);
    expect(r.totais.selic).toBeGreaterThan(0); // mar/2024 na fase Selic
  });

  it("IPCA negativo reduz o capital", () => {
    const r = calcular(
      entrada({
        parcelas: [{ descricao: "P", valor: 10000, data: "2026-07-01" }],
        dataFinal: "2026-09-01",
      }),
      ind,
    );
    expect(r.erros).toEqual([]);
    // jul: taxa legal = selic[26-06]=1,12 − ipca15[26-06]=0,41 = 0,71 → juros 71,00
    //      ipca[26-07]=0,07 → correção +7,00 → capital 10007,00
    // ago: taxa legal = selic[26-07]=1,22 − ipca15[26-07]=0,06 = 1,16
    //      juros = 10007 × 0,0116 = 116,0812
    //      ipca[26-08]=−0,32 → capital = 10007 × 0,9968 = 9974,9776
    expect(r.totais.correcao).toBe(-25.02); // r2(7 − 32,0224)
    expect(r.totais.juros).toBe(187.08); // r2(71 + 116,0812)
    expect(r.totais.total).toBe(10162.06);
  });

  it("modo convencionado: juros simples vs compostos", () => {
    const base = {
      modo: "convencionado" as const,
      parcelas: [{ descricao: "P", valor: 1000, data: "2026-10-01" }],
      dataFinal: "2026-12-01",
      jurosConv: { taxaMensal: 1, tipo: "simples" as const },
    };
    const simples = calcular(entrada({ ...base, jurosConv: { taxaMensal: 1, tipo: "simples" } }), ind);
    const compostos = calcular(entrada({ ...base, jurosConv: { taxaMensal: 1, tipo: "compostos" } }), ind);
    // simples: 10,00 (out) + 1001,40 × 1% = 10,014 (nov) → 20,01
    expect(simples.totais.juros).toBe(20.01);
    // compostos: 10,00 (out) + (1001,40 + 10) × 1% = 10,114 (nov) → 20,11
    expect(compostos.totais.juros).toBe(20.11);
    // correção idêntica nos dois: r2(1,40 + 3,60504) = 5,01
    expect(simples.totais.correcao).toBe(5.01);
    expect(compostos.totais.correcao).toBe(5.01);
  });
});

describe("calcular — despesas, honorários e art. 523", () => {
  it("despesas corrigem só pelo IPCA, nunca ganham juros", () => {
    const r = calcular(
      entrada({
        jurosConv: { taxaMensal: 5, tipo: "simples" },
        despesas: [{ descricao: "Custas", valor: 500, data: "2026-10-01" }],
      }),
      ind,
    );
    expect(r.erros).toEqual([]);
    expect(r.despesas).toHaveLength(1);
    expect(r.despesas[0].res.juros).toBe(0);
    expect(r.despesas[0].res.linhas.every((l) => l.regra === "ipca")).toBe(true);
    expect(r.despesas[0].res.total).toBeCloseTo(500 * 1.0014, 6); // ipca[2026-10]=0,14
  });

  it("honorários fixos são corrigidos pelo IPCA desde a data do arbitramento", () => {
    const r = calcular(
      entrada({ dataFinal: "2026-12-01", honorarios: { tipo: "fixo", valor: 1000, data: "2026-11-01" } }),
      ind,
    );
    expect(r.erros).toEqual([]);
    // ipca[2026-11]=0,36 → 1000 × 0,0036 = 3,60
    expect(r.totais.honorarios).toBe(1003.6);
    expect(r.honorariosFixo?.res.juros).toBe(0);
  });

  it("honorários percentuais usam a base escolhida", () => {
    const r = calcular(
      entrada({ honorarios: { tipo: "percentual", percentual: 10, base: "atualizado" } }),
      ind,
    );
    // débito 1005,20 × 10% = 100,52
    expect(r.totais.honorarios).toBe(100.52);
    const nominal = calcular(
      entrada({ honorarios: { tipo: "percentual", percentual: 10, base: "nominal" } }),
      ind,
    );
    expect(nominal.totais.honorarios).toBe(100);
  });

  it("art. 523: base, multa e honorários sobre o restante do pagamento parcial", () => {
    const r = calcular(
      entrada({
        parcelas: [{ descricao: "P", valor: 1000, data: "2026-11-01" }],
        dataFinal: "2026-12-01",
        multaConv: { percentual: 2, base: "principal" },
        despesas: [{ descricao: "Custas", valor: 500, data: "2026-11-01" }],
        honorarios: { tipo: "percentual", percentual: 10, base: "atualizado" },
        cumprimento: {
          ativo: true,
          multaPct: 10,
          honorariosPct: 10,
          incluirHonorariosECustas: true,
          pagamentoParcial: 100,
        },
      }),
      ind,
    );
    expect(r.erros).toEqual([]);
    const t = r.totais;
    // débito: 1000 + ipca[26-11]=0,36 → +3,60; juros = selic[26-10]−ipca15[26-10] = 0,75 → +7,50
    expect(t.debitoAtualizado).toBe(1011.1);
    expect(t.multaConvencional).toBe(20); // 2% × 1000
    expect(t.despesas).toBe(501.8); // 500 + 1,80
    expect(t.honorarios).toBe(101.11); // 10% × 1011,10
    expect(t.subtotal).toBe(1634.01); // 1011,10 + 20 + 501,80 + 101,11
    expect(t.baseCumprimento).toBe(1534.01); // 1634,01 − 100
    expect(t.multa523).toBe(153.4); // 10% do restante
    expect(t.honorarios523).toBe(153.4);
    expect(t.total).toBe(1840.81); // 1534,01 (restante) + 153,40 + 153,40
  });

  it("sem cumprimento ativo, pagamento parcial é ignorado", () => {
    const r = calcular(
      entrada({
        cumprimento: {
          ativo: false,
          multaPct: 10,
          honorariosPct: 10,
          incluirHonorariosECustas: true,
          pagamentoParcial: 999,
        },
      }),
      ind,
    );
    expect(r.totais.pagamentoParcial).toBe(0);
    expect(r.totais.multa523).toBe(0);
    expect(r.totais.total).toBe(r.totais.subtotal);
  });
});

describe("calcular — validação e avisos", () => {
  it("rejeita data de início dos juros posterior à data final (juros zerados silenciosos)", () => {
    const r = calcular(entrada({ dataJuros: "2027-06-01", dataFinal: "2026-12-18" }), ind);
    expect(r.erros.length).toBe(1);
    expect(r.erros[0]).toContain("posterior à data final");
    expect(r.totais.total).toBe(0); // bloqueado, não calcula
  });

  it("rejeita parcela com data posterior à data final", () => {
    const r = calcular(
      entrada({ parcelas: [{ descricao: "P", valor: 100, data: "2027-01-01" }], dataFinal: "2026-12-18" }),
      ind,
    );
    expect(r.erros.some((e) => e.includes("posterior à data final"))).toBe(true);
  });

  it("rejeita data-base anterior ao início das séries (07/1994)", () => {
    const r = calcular(
      entrada({ parcelas: [{ descricao: "P", valor: 100, data: "1993-06-01" }], dataFinal: "1995-01-01" }),
      ind,
    );
    expect(r.erros.some((e) => e.includes("07/1994"))).toBe(true);
  });

  it("exige ao menos um principal", () => {
    const r = calcular(entrada({ parcelas: [] }), ind);
    expect(r.erros.some((e) => e.includes("ao menos um valor principal"))).toBe(true);
  });

  it("avisa sobre índices ainda não divulgados e não os aplica", () => {
    const r = calcular(
      entrada({
        parcelas: [{ descricao: "P", valor: 1000, data: "2026-11-15" }],
        dataFinal: "2027-03-01",
      }),
      ind,
    );
    expect(r.erros).toEqual([]);
    expect(r.avisos.some((a) => a.includes("IPCA de 12/2026"))).toBe(true);
    expect(r.avisos.some((a) => a.includes("Taxa legal de 01/2027"))).toBe(true);
    // dez/2026 sem IPCA: capital não muda naquele período
    const dez = r.parcelas[0].res.linhas.find((l) => l.mes === "2026-12");
    expect(dez?.indice).toBeNull();
    expect(dez?.correcao).toBe(0);
    // mas os juros da taxa legal de dez (base selic 11/2026) continuam
    expect(dez?.taxaJuros).toBe(0.75);
    expect(dez?.juros).toBeGreaterThan(0);
  });

  it("quando a taxa legal falta, zera os juros do período com aviso", () => {
    const r = calcular(
      entrada({
        parcelas: [{ descricao: "P", valor: 1000, data: "2026-11-15" }],
        dataFinal: "2027-03-01",
      }),
      ind,
    );
    const jan = r.parcelas[0].res.linhas.find((l) => l.mes === "2027-01");
    expect(jan?.taxaJuros).toBe(0);
    expect(jan?.juros).toBe(0);
    expect(r.avisos.some((a) => a.includes("Taxa legal de 01/2027"))).toBe(true);
  });

  it("parcela na própria data final não gera nenhum acréscimo", () => {
    const r = calcular(
      entrada({ parcelas: [{ descricao: "P", valor: 1000, data: "2026-11-15" }], dataFinal: "2026-11-15" }),
      ind,
    );
    expect(r.erros).toEqual([]);
    expect(r.totais.total).toBe(1000);
    expect(r.parcelas[0].res.linhas).toHaveLength(0);
  });
});

describe("memorial — consistência", () => {
  it("cada linha obedece total = capital + juros e a última bate com o resultado", () => {
    const r = calcular(
      entrada({
        parcelas: [{ descricao: "P", valor: 12345.67, data: "2023-06-15" }],
        dataFinal: "2026-12-18",
        honorarios: { tipo: "percentual", percentual: 10, base: "atualizado" },
      }),
      ind,
    );
    expect(r.erros).toEqual([]);
    const linhas = r.parcelas[0].res.linhas;
    expect(linhas.length).toBeGreaterThan(30); // ~42 meses
    for (const l of linhas) {
      expect(l.total).toBeCloseTo(l.capital + l.jurosAcum, 8);
      expect(l.dias).toBeGreaterThan(0);
      expect(l.fracao).toBeGreaterThan(0);
      expect(l.fracao).toBeLessThanOrEqual(1);
    }
    const ultima = linhas[linhas.length - 1];
    expect(ultima.fim).toBe("2026-12-17"); // dia final não é contado (documentado no formulário)
    expect(r.totais.debitoAtualizado).toBeCloseTo(ultima.total, 1);
    // conservação: principal + correção + selic + juros = débito atualizado
    const { principal, correcao, selic, juros, debitoAtualizado } = r.totais;
    expect(r2(principal + correcao + selic + juros)).toBe(debitoAtualizado);
  });

  it("os períodos são contíguos e cobrem todo o intervalo", () => {
    const r = calcular(
      entrada({ parcelas: [{ descricao: "P", valor: 1000, data: "2026-10-15" }], dataFinal: "2026-12-20" }),
      ind,
    );
    const linhas = r.parcelas[0].res.linhas;
    expect(linhas[0].inicio).toBe("2026-10-15");
    for (let i = 1; i < linhas.length; i++) {
      expect(diaNum(linhas[i].inicio)).toBe(diaNum(linhas[i - 1].fim) + 1);
    }
    expect(diaNum(linhas[linhas.length - 1].fim)).toBe(diaNum("2026-12-20") - 1);
  });
});
