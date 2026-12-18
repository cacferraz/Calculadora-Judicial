import { describe, expect, it } from "vitest";
import { FormStateSchema, SalvarCalculoSchema } from "./schema";
import { formInicial } from "./form";

/** Payload idêntico ao que o cliente envia em POST /api/calculos. */
function payloadValido() {
  const form = { ...formInicial(), titulo: "Ação de cobrança", processo: "0000000-00.0000.0.00.0000" };
  form.dataFinal = "2026-12-18";
  return { titulo: form.titulo, processo: form.processo, entrada: form, resumo: { total: 1234.56, dataFinal: form.dataFinal } };
}

describe("SalvarCalculoSchema", () => {
  it("aceita o payload gerado pelo formulário", () => {
    const r = SalvarCalculoSchema.safeParse(payloadValido());
    expect(r.success).toBe(true);
  });

  it("rejeita payload sem entrada/resumo (que antes passava como `typeof === object`)", () => {
    expect(SalvarCalculoSchema.safeParse({ titulo: "x" }).success).toBe(false);
    expect(SalvarCalculoSchema.safeParse({ titulo: "x", entrada: "texto", resumo: {} }).success).toBe(false);
    expect(SalvarCalculoSchema.safeParse({ titulo: "x", entrada: [], resumo: {} }).success).toBe(false);
  });

  it("rejeita título vazio", () => {
    const p = payloadValido();
    expect(SalvarCalculoSchema.safeParse({ ...p, titulo: "  " }).success).toBe(false);
  });

  it("rejeita modo inválido na entrada", () => {
    const p = payloadValido();
    p.entrada.modo = "outra-coisa" as never;
    expect(SalvarCalculoSchema.safeParse(p).success).toBe(false);
  });

  it("rejeita títulos além do limite e campos não-string", () => {
    const p = payloadValido();
    expect(SalvarCalculoSchema.safeParse({ ...p, titulo: "x".repeat(201) }).success).toBe(false);
    expect(SalvarCalculoSchema.safeParse({ ...p, entrada: { ...p.entrada, parcelas: 42 } }).success).toBe(false);
  });
});

describe("FormStateSchema (leitura de cálculos salvos)", () => {
  it("aceita o formulário atual e preserva campos desconhecidos (versões antigas)", () => {
    const form = { ...formInicial(), campoDeOutraVersao: "preservar" };
    const r = FormStateSchema.safeParse(form);
    expect(r.success).toBe(true);
    if (r.success) expect((r.data as Record<string, unknown>).campoDeOutraVersao).toBe("preservar");
  });

  it("rejeita registro corrompido em vez de quebrar a UI", () => {
    expect(FormStateSchema.safeParse(null).success).toBe(false);
    expect(FormStateSchema.safeParse({ modo: "automatico" }).success).toBe(false);
    const quebrado = { ...formInicial(), parcelas: [{ id: "x" }] }; // sem valor/data
    expect(FormStateSchema.safeParse(quebrado).success).toBe(false);
  });
});
