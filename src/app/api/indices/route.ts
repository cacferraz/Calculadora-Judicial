import { carregarIndices } from "@/lib/indices-server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const forcar = new URL(req.url).searchParams.get("refresh") === "1";
  const payload = await carregarIndices(forcar);
  return Response.json(payload);
}
