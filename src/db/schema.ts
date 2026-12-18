import {
  doublePrecision,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/** Cache local das séries do Banco Central (SGS): selic, ipca, ipca15. */
export const indices = pgTable(
  "indices",
  {
    serie: text("serie").notNull(),
    ref: text("ref").notNull(), // YYYY-MM
    valor: doublePrecision("valor").notNull(), // variação mensal em %
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.serie, t.ref] })],
);

/** Cálculos salvos pelo usuário. */
export const calculos = pgTable("calculos", {
  id: serial("id").primaryKey(),
  titulo: text("titulo").notNull(),
  processo: text("processo").notNull().default(""),
  entrada: jsonb("entrada").notNull(),
  resumo: jsonb("resumo").notNull(),
  // timestamptz: evita deslocamento de fuso na exibição no navegador.
  criadoEm: timestamp("criado_em", { withTimezone: true }).defaultNow().notNull(),
});
