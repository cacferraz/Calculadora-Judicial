import "dotenv/config";
import { defineConfig } from "drizzle-kit";

/**
 * Configuração do Drizzle Kit.
 *
 * A URL vem do ambiente (`.env`, se presente); o fallback abaixo é apenas o
 * endereço de desenvolvimento local padrão — nunca coloque credenciais reais
 * neste arquivo.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/app_db",
  },
});
