import { desc } from "drizzle-orm";
import { db } from "@/db";
import { calculos } from "@/db/schema";
import { exigirSessao } from "@/lib/auth";
import { SalvarCalculoSchema } from "@/lib/schema";

export const dynamic = "force-dynamic";

/** Limite de tamanho do corpo do POST (bytes). */
const MAX_BODY = 256 * 1024;
const LIMIT_PADRAO = 100;
const LIMIT_MAX = 500;

export async function GET(req: Request) {
  // Com AUTH_PASSWORD definido, lista cálculos de TODOS os usuários da
  // instância apenas com sessão válida; sem senha, a instância é aberta.
  const negado = exigirSessao(req);
  if (negado) return negado;

  try {
    const url = new URL(req.url);
    const limitRaw = Number(url.searchParams.get("limit"));
    const offsetRaw = Number(url.searchParams.get("offset"));
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(Math.trunc(limitRaw), 1), LIMIT_MAX)
      : LIMIT_PADRAO;
    const offset = Number.isFinite(offsetRaw) ? Math.max(Math.trunc(offsetRaw), 0) : 0;

    const rows = await db
      .select({
        id: calculos.id,
        titulo: calculos.titulo,
        processo: calculos.processo,
        resumo: calculos.resumo,
        criadoEm: calculos.criadoEm,
      })
      .from(calculos)
      .orderBy(desc(calculos.criadoEm))
      .limit(limit)
      .offset(offset);
    return Response.json({ calculos: rows, limit, offset });
  } catch {
    return Response.json({ error: "Falha ao listar cálculos." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  // Protegido quando AUTH_PASSWORD está definido (opt-in); sem senha, abre.
  const negado = exigirSessao(req);
  if (negado) return negado;

  try {
    const contentLength = Number(req.headers.get("content-length") ?? 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY) {
      return Response.json({ error: "Payload muito grande." }, { status: 413 });
    }

    const body = await req.json().catch(() => null);
    const parsed = SalvarCalculoSchema.safeParse(body);
    if (!parsed.success) {
      const problema = parsed.error.issues[0];
      const campo = problema?.path.join(".") || "dados";
      return Response.json(
        { error: `Dados do cálculo inválidos (${campo}): ${problema?.message ?? "formato incorreto"}` },
        { status: 400 },
      );
    }

    // Rede de segurança para requests sem Content-Length (chunked).
    if (JSON.stringify(parsed.data).length > MAX_BODY) {
      return Response.json({ error: "Payload muito grande." }, { status: 413 });
    }

    const [row] = await db
      .insert(calculos)
      .values({
        titulo: parsed.data.titulo.trim().slice(0, 200),
        processo: parsed.data.processo.trim().slice(0, 100),
        entrada: parsed.data.entrada,
        resumo: parsed.data.resumo,
      })
      .returning({ id: calculos.id });
    return Response.json({ id: row.id });
  } catch {
    return Response.json({ error: "Falha ao salvar o cálculo." }, { status: 500 });
  }
}
