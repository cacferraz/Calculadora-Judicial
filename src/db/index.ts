import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * Acesso ao Postgres com inicialização preguiçosa (lazy).
 *
 * `DATABASE_URL` só é exigido no primeiro acesso real ao banco — nunca no
 * import do módulo. Assim `next build` funciona sem banco configurado e o
 * `/api/health` consegue responder `{ ok: false }` em vez de derrubar o
 * build/fetch. O aplicativo opera sem banco: os índices têm base embutida
 * (`src/data`) e os cálculos salvos ficam apenas indisponíveis.
 */

const globalForDb = globalThis as typeof globalThis & {
  __calculadoraPool?: Pool;
  __calculadoraDb?: NodePgDatabase;
};

function criarPool(): Pool {
  if (globalForDb.__calculadoraPool) return globalForDb.__calculadoraPool;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL não configurado. Copie .env.example para .env e informe a conexão com o Postgres.",
    );
  }

  const pool = new Pool({ connectionString: databaseUrl, max: 10 });
  // Um erro em cliente ocioso sem listener derruba o processo do Node.
  pool.on("error", (err) => {
    console.error("[db] erro em cliente ocioso do pool:", err.message);
  });

  globalForDb.__calculadoraPool = pool;
  return pool;
}

function criarDb(): NodePgDatabase {
  if (globalForDb.__calculadoraDb) return globalForDb.__calculadoraDb;
  const db = drizzle(criarPool());
  globalForDb.__calculadoraDb = db;
  return db;
}

/** Cria um Proxy que só resolve o alvo (e a conexão) na primeira propriedade acessada. */
function lazy<T extends object>(obter: () => T): T {
  return new Proxy({} as T, {
    get: (_t, prop) => {
      const alvo = obter() as unknown as Record<PropertyKey, unknown>;
      const valor = alvo[prop];
      return typeof valor === "function" ? valor.bind(alvo) : valor;
    },
    has: (_t, prop) => Reflect.has(obter(), prop),
  });
}

/** Instância do Drizzle; a conexão só acontece na primeira query. */
export const db: NodePgDatabase = lazy(criarDb);
