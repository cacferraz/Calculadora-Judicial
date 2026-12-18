import { z } from "zod";

/**
 * Schemas Zod dos dados persistidos em `/api/calculos`.
 *
 * Usados em dois pontos:
 *  - servidor: validação da gravação (POST) — rejeita payloads arbitrários;
 *  - cliente: validação da leitura (GET) — um registro antigo/corrompido
 *    produz mensagem de erro em vez de derrubar a UI com cast às cegas.
 *
 * `.passthrough()` preserva campos desconhecidos (compatibilidade com cálculos
 * salvos por versões anteriores/futuras do formulário).
 */

const texto = (max: number) => z.string().max(max);

export const ItemFormSchema = z
  .object({
    id: texto(64),
    descricao: texto(500),
    valor: texto(64),
    data: texto(32),
  })
  .passthrough();

export const FormStateSchema = z
  .object({
    titulo: texto(200),
    processo: texto(100),
    modo: z.enum(["automatico", "selic", "ipca_legal", "convencionado"]),
    parcelas: z.array(ItemFormSchema).max(500),
    dataJuros: texto(32),
    dataFinal: texto(32),
    convTaxa: texto(64),
    convTipo: z.enum(["simples", "compostos"]),
    multaConvAtiva: z.boolean(),
    multaConvPct: texto(64),
    multaConvBase: z.enum(["principal", "atualizado"]),
    despesas: z.array(ItemFormSchema).max(500),
    honTipo: z.enum(["nenhum", "percentual", "fixo"]),
    honPct: texto(64),
    honBase: z.enum(["atualizado", "corrigido", "nominal"]),
    honFixoValor: texto(64),
    honFixoData: texto(32),
    cumprAtivo: z.boolean(),
    cumprMultaPct: texto(64),
    cumprHonPct: texto(64),
    cumprIncluirHonCustas: z.boolean(),
    cumprPagParcial: texto(64),
  })
  .passthrough();

export const ResumoSchema = z
  .object({
    total: z.number().finite().optional(),
    dataFinal: texto(32).optional(),
  })
  .passthrough();

export const SalvarCalculoSchema = z.object({
  titulo: z
    .string()
    .trim()
    .min(1, "Informe um título para salvar o cálculo.")
    .max(200),
  processo: texto(100).optional().default(""),
  entrada: FormStateSchema,
  resumo: ResumoSchema,
});

export type FormStateSalvo = z.infer<typeof FormStateSchema>;
