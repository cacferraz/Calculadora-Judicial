import { problemaDeConfiguracao, sessaoValida, tokenDaRequisicao } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Estado público da sessão: ajuda a UI a decidir se mostra o botão de login. */
export async function GET(req: Request) {
  const configurado = problemaDeConfiguracao() === null;
  return Response.json({
    configurado,
    autenticado: configurado && sessaoValida(tokenDaRequisicao(req)),
  });
}
