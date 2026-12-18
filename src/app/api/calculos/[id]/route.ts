import { eq } from "drizzle-orm";
import { db } from "@/db";
import { calculos } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) return Response.json({ error: "ID inválido." }, { status: 400 });
  try {
    const [row] = await db.select().from(calculos).where(eq(calculos.id, n));
    if (!row) return Response.json({ error: "Cálculo não encontrado." }, { status: 404 });
    return Response.json(row);
  } catch {
    return Response.json({ error: "Falha ao buscar o cálculo." }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) return Response.json({ error: "ID inválido." }, { status: 400 });
  try {
    const removidos = await db
      .delete(calculos)
      .where(eq(calculos.id, n))
      .returning({ id: calculos.id });
    // Antes o endpoint respondia { ok: true } mesmo sem remover nada,
    // e a UI encobria a falha ao apenas recarregar a lista.
    if (removidos.length === 0) {
      return Response.json({ error: "Cálculo não encontrado." }, { status: 404 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Falha ao excluir o cálculo." }, { status: 500 });
  }
}
