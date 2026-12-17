import { desc } from "drizzle-orm";
import { db } from "@/db";
import { calculos } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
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
      .limit(100);
    return Response.json({ calculos: rows });
  } catch {
    return Response.json({ error: "Falha ao listar cálculos." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      titulo?: string;
      processo?: string;
      entrada?: unknown;
      resumo?: unknown;
    };
    const titulo = (body.titulo ?? "").toString().trim().slice(0, 200);
    if (!titulo) return Response.json({ error: "Informe um título para salvar o cálculo." }, { status: 400 });
    if (!body.entrada || typeof body.entrada !== "object" || !body.resumo || typeof body.resumo !== "object")
      return Response.json({ error: "Dados do cálculo inválidos." }, { status: 400 });

    const [row] = await db
      .insert(calculos)
      .values({
        titulo,
        processo: (body.processo ?? "").toString().trim().slice(0, 100),
        entrada: body.entrada,
        resumo: body.resumo,
      })
      .returning({ id: calculos.id });
    return Response.json({ id: row.id });
  } catch {
    return Response.json({ error: "Falha ao salvar o cálculo." }, { status: 500 });
  }
}
