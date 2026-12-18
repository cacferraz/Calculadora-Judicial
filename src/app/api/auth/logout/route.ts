import { ehHttps, montarCookieLimpo } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Encerra a sessão atual (o cookie é assinado, então sair aqui basta). */
export async function POST(req: Request) {
  return Response.json(
    { ok: true },
    { headers: { "set-cookie": montarCookieLimpo(ehHttps(req)) } },
  );
}
