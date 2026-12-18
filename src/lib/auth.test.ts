import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  NOME_COOKIE,
  VALIDADE_MS,
  criarTokenSessao,
  ehHttps,
  exigirSessao,
  ipDaRequisicao,
  lerCookie,
  limparFalhasLogin,
  loginBloqueado,
  montarCookieLimpo,
  montarCookieSessao,
  problemaDeConfiguracao,
  registrarFalhaLogin,
  senhaConfigurada,
  sessaoValida,
  validarSenha,
} from "./auth";

const SENHA = "senha-de-teste-123";

beforeEach(() => {
  process.env.AUTH_PASSWORD = SENHA;
  delete process.env.AUTH_SECRET;
});

afterEach(() => {
  delete process.env.AUTH_PASSWORD;
  delete process.env.AUTH_SECRET;
});

function reqComCookie(token: string | null): Request {
  return new Request("http://localhost/api/calculos", {
    headers: token ? { cookie: `${NOME_COOKIE}=${token}` } : {},
  });
}

describe("configuração da senha (opcional / opt-in)", () => {
  it("sem AUTH_PASSWORD a autenticação fica desligada (nada é exigido)", () => {
    delete process.env.AUTH_PASSWORD;
    expect(problemaDeConfiguracao()).toContain("AUTH_PASSWORD");
    expect(senhaConfigurada()).toBe(false);
  });

  it("qualquer senha definida habilita a autenticação (sem downgrade silencioso)", () => {
    process.env.AUTH_PASSWORD = "curta";
    expect(problemaDeConfiguracao()).toBeNull();
    expect(senhaConfigurada()).toBe(true);
  });

  it("senha configurada está ativa", () => {
    expect(problemaDeConfiguracao()).toBeNull();
    expect(senhaConfigurada()).toBe(true);
  });
});

describe("validarSenha", () => {
  it("aceita a senha correta e rejeita a errada (inclusive vazio)", () => {
    expect(validarSenha(SENHA)).toBe(true);
    expect(validarSenha("errada")).toBe(false);
    expect(validarSenha("")).toBe(false);
    expect(validarSenha(SENHA + "x")).toBe(false);
  });

  it("rejeita tudo quando não configurado", () => {
    delete process.env.AUTH_PASSWORD;
    expect(validarSenha("qualquer")).toBe(false);
  });
});

describe("tokens de sessão", () => {
  const t0 = 1_700_000_000_000; // instante fixo quaisquer

  it("token recém-criado é válido", () => {
    const token = criarTokenSessao(t0);
    expect(sessaoValida(token, t0 + 1)).toBe(true);
    expect(sessaoValida(token, t0 + VALIDADE_MS - 1)).toBe(true);
  });

  it("expira exatamente na validade", () => {
    const token = criarTokenSessao(t0);
    expect(sessaoValida(token, t0 + VALIDADE_MS)).toBe(false);
    expect(sessaoValida(token, t0 + VALIDADE_MS + 1)).toBe(false);
  });

  it("rejeita token adulterado, malformado ou vazio", () => {
    const token = criarTokenSessao(t0);
    const [v, exp, sig] = token.split(".");
    expect(sessaoValida(`${v}.${exp}.${"A".repeat(sig.length)}`, t0 + 1)).toBe(false); // assinatura trocada
    expect(sessaoValida(`${v}.${Number(exp) + 1}.${sig}`, t0 + 1)).toBe(false); // exp estendido
    expect(sessaoValida("v2.9999999999999.abc", t0 + 1)).toBe(false);
    expect(sessaoValida("lixo", t0 + 1)).toBe(false);
    expect(sessaoValida("", t0 + 1)).toBe(false);
    expect(sessaoValida(null, t0 + 1)).toBe(false);
    expect(sessaoValida(undefined, t0 + 1)).toBe(false);
  });

  it("trocar a senha invalida sessões existentes", () => {
    const token = criarTokenSessao(t0);
    process.env.AUTH_PASSWORD = "outra-senha-45678";
    expect(sessaoValida(token, t0 + 1)).toBe(false);
  });

  it("remover a senha invalida sessões existentes", () => {
    const token = criarTokenSessao(t0);
    delete process.env.AUTH_PASSWORD;
    expect(sessaoValida(token, t0 + 1)).toBe(false);
  });

  it("AUTH_SECRET extra também participa da assinatura", () => {
    const semSegredo = criarTokenSessao(t0);
    process.env.AUTH_SECRET = "segredo-extra";
    expect(sessaoValida(semSegredo, t0 + 1)).toBe(false);
    const comSegredo = criarTokenSessao(t0);
    expect(sessaoValida(comSegredo, t0 + 1)).toBe(true);
  });
});

describe("cookies", () => {
  it("cookie de sessão é HttpOnly, SameSite=Lax, Path=/ e expira em 30 dias", () => {
    const c = montarCookieSessao("abc.def.ghi", false);
    expect(c).toContain(`${NOME_COOKIE}=abc.def.ghi`);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("Path=/");
    expect(c).toContain(`Max-Age=${Math.floor(VALIDADE_MS / 1000)}`);
    expect(c).not.toContain("Secure");
  });

  it("Secure só em HTTPS", () => {
    expect(montarCookieSessao("t", true)).toContain("Secure");
    expect(montarCookieLimpo(true)).toContain("Secure");
    expect(montarCookieLimpo(false)).not.toContain("Secure");
    expect(montarCookieLimpo(false)).toContain("Max-Age=0");
  });

  it("lerCookie extrai o valor certo em header com vários cookies", () => {
    const header = `outro=1; ${NOME_COOKIE}=v1.123.sig; terceiro=x`;
    expect(lerCookie(header, NOME_COOKIE)).toBe("v1.123.sig");
    expect(lerCookie(header, "ausente")).toBeNull();
    expect(lerCookie(null, NOME_COOKIE)).toBeNull();
    expect(lerCookie(`${NOME_COOKIE}=${encodeURIComponent("a=b")}`, NOME_COOKIE)).toBe("a=b");
  });
});

describe("ehHttps", () => {
  it("confia no x-forwarded-proto e cai para a URL", () => {
    expect(ehHttps(new Request("https://app.exemplo/api", { headers: { "x-forwarded-proto": "http" } }))).toBe(false);
    expect(ehHttps(new Request("http://app.exemplo/api", { headers: { "x-forwarded-proto": "https" } }))).toBe(true);
    expect(ehHttps(new Request("https://app.exemplo/api"))).toBe(true);
    expect(ehHttps(new Request("http://localhost:3000/api"))).toBe(false);
  });
});

describe("exigirSessao (guarda dos endpoints protegidos)", () => {
  it("sem senha configurada libera tudo — nenhuma funcionalidade exige autenticação", () => {
    delete process.env.AUTH_PASSWORD;
    expect(exigirSessao(reqComCookie(null))).toBeNull();
    expect(exigirSessao(reqComCookie("qualquer-coisa"))).toBeNull();
  });

  it("com senha configurada: 401 sem cookie ou com token inválido", () => {
    expect(exigirSessao(reqComCookie(null))?.status).toBe(401);
    expect(exigirSessao(reqComCookie("v1.1.xxx"))?.status).toBe(401);
  });

  it("com senha configurada: libera (null) com sessão válida", () => {
    const token = criarTokenSessao();
    expect(exigirSessao(reqComCookie(token))).toBeNull();
  });
});

describe("limite de tentativas de login", () => {
  it("bloqueia após 8 falhas na janela e libera ao expirar", () => {
    const ip = "ip-bloqueio";
    const agora = 1_700_000_000_000;
    for (let i = 0; i < 7; i++) registrarFalhaLogin(ip, agora);
    expect(loginBloqueado(ip, agora)).toBe(false);
    registrarFalhaLogin(ip, agora);
    expect(loginBloqueado(ip, agora)).toBe(true);
    // fora da janela de 15 min desbloqueia
    expect(loginBloqueado(ip, agora + 15 * 60_000 + 1)).toBe(false);
    limparFalhasLogin(ip);
  });

  it("acerto limpa as falhas anteriores", () => {
    const ip = "ip-limpeza";
    const agora = 1_700_000_000_000;
    registrarFalhaLogin(ip, agora);
    registrarFalhaLogin(ip, agora);
    limparFalhasLogin(ip);
    expect(loginBloqueado(ip, agora)).toBe(false);
    expect(loginBloqueado(ip, agora + 1)).toBe(false);
  });

  it("IPs são independentes", () => {
    const agora = 1_700_000_000_000;
    for (let i = 0; i < 8; i++) registrarFalhaLogin("ip-a", agora);
    expect(loginBloqueado("ip-a", agora)).toBe(true);
    expect(loginBloqueado("ip-b", agora)).toBe(false);
  });
});

describe("ipDaRequisicao", () => {
  it("usa o primeiro XFF ou 'local'", () => {
    expect(ipDaRequisicao(new Request("http://x/", { headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" } }))).toBe(
      "1.2.3.4",
    );
    expect(ipDaRequisicao(new Request("http://x/"))).toBe("local");
  });
});
