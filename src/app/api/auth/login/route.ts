import {
  criarTokenSessao,
  ehHttps,
  ipDaRequisicao,
  limparFalhasLogin,
  loginBloqueado,
  montarCookieSessao,
  problemaDeConfiguracao,
  registrarFalhaLogin,
  validarSenha,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const problema = problemaDeConfiguracao();
  if (problema) return Response.json({ error: problema }, { status: 503 });

  const ip = ipDaRequisicao(req);
  if (loginBloqueado(ip)) {
    return Response.json(
      { error: "Muitas tentativas de login. Aguarde alguns minutos e tente novamente." },
      { status: 429, headers: { "Retry-After": "900" } },
    );
  }

  const body = (await req.json().catch(() => null)) as { senha?: unknown } | null;
  const senha = body?.senha;
  if (typeof senha !== "string" || senha.length === 0) {
    return Response.json({ error: "Informe a senha." }, { status: 400 });
  }

  if (!validarSenha(senha)) {
    registrarFalhaLogin(ip);
    return Response.json({ error: "Senha incorreta." }, { status: 401 });
  }

  limparFalhasLogin(ip);
  const token = criarTokenSessao();
  return Response.json(
    { ok: true },
    { headers: { "set-cookie": montarCookieSessao(token, ehHttps(req)) } },
  );
}
