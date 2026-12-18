/**
 * Autenticação da instância — **opcional**: nenhuma funcionalidade exige
 * `AUTH_PASSWORD`. Sem senha configurada, a API de cálculos salvos opera
 * aberta (uso local/confiável). Quando `AUTH_PASSWORD` é definida, os
 * endpoints protegidos passam a exigir sessão (login + cookie assinado).
 *
 * Decisões de design:
 *  - **Opt-in**: ausente ou curta demais (< 8 caracteres), a senha desliga
 *    a autenticação — `exigirSessao` libera sem sessão.
 *  - A chave de assinatura deriva de `AUTH_SECRET` (opcional) e da senha:
 *    trocar/remover a senha invalida todas as sessões existentes.
 *  - Cookie `HttpOnly; SameSite=Lax` (30 dias); `Secure` apenas em HTTPS,
 *    para não quebrar `npm start` em HTTP local.
 *  - Este módulo importa `node:crypto` — nunca deve ser importado por
 *    componentes de cliente (o build do Next falha, e o CI pega).
 */

import crypto from "node:crypto";

export const NOME_COOKIE = "cj_sessao";
export const VALIDADE_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias

/**
 * A presença de `AUTH_PASSWORD` (não vazia) liga a autenticação.
 * Sem ela nada é exigido; com ela, sempre — nunca há "senha definida
 * mas desativada" (evita downgrade silencioso e bloqueio por senha curta).
 * Recomenda-se senha forte (ex.: `openssl rand -base64 24`).
 */
export function senhaConfigurada(): boolean {
  return Boolean(process.env.AUTH_PASSWORD);
}

/** Explica como habilitar a autenticação, ou `null` se ela estiver ativa. */
export function problemaDeConfiguracao(): string | null {
  if (!senhaConfigurada()) {
    return "Autenticação não habilitada: defina AUTH_PASSWORD no .env para ativá-la.";
  }
  return null;
}

function hash(s: string): Buffer {
  return crypto.createHash("sha256").update(s, "utf8").digest();
}

/** Comparação em tempo constante (hashes de 32 bytes evitam vazamento por tamanho). */
export function validarSenha(senha: string): boolean {
  if (!senhaConfigurada() || typeof senha !== "string") return false;
  return crypto.timingSafeEqual(hash(process.env.AUTH_PASSWORD as string), hash(senha));
}

function chaveSessao(): Buffer {
  const material = `${process.env.AUTH_SECRET ?? ""}\u0000${process.env.AUTH_PASSWORD ?? ""}`;
  return hash(material);
}

function assinar(base: string): string {
  return crypto.createHmac("sha256", chaveSessao()).update(base).digest("base64url");
}

/** Token no formato `v1.<exp>.<assinatura>` — stateless e verificável. */
export function criarTokenSessao(agora: number = Date.now()): string {
  const exp = agora + VALIDADE_MS;
  const base = `v1.${exp}`;
  return `${base}.${assinar(base)}`;
}

export function sessaoValida(
  token: string | null | undefined,
  agora: number = Date.now(),
): boolean {
  if (!token || !senhaConfigurada()) return false;
  const partes = token.split(".");
  if (partes.length !== 3 || partes[0] !== "v1") return false;
  const [, expStr, assinatura] = partes;
  const exp = Number(expStr);
  if (!Number.isSafeInteger(exp) || exp <= agora) return false;
  const esperado = assinar(`v1.${expStr}`);
  if (assinatura.length !== esperado.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(assinatura, "utf8"), Buffer.from(esperado, "utf8"));
  } catch {
    return false;
  }
}

/** Lê um valor de cookie em um cabeçalho `Cookie:` arbitrário. */
export function lerCookie(cabecalho: string | null, nome: string): string | null {
  if (!cabecalho) return null;
  for (const par of cabecalho.split(";")) {
    const eq = par.indexOf("=");
    if (eq < 0) continue;
    if (par.slice(0, eq).trim() !== nome) continue;
    return decodeURIComponent(par.slice(eq + 1).trim());
  }
  return null;
}

export function tokenDaRequisicao(req: Request): string | null {
  return lerCookie(req.headers.get("cookie"), NOME_COOKIE);
}

/** true quando a requisição chegou por HTTPS (proxy com `x-forwarded-proto`). */
export function ehHttps(req: Request): boolean {
  const encaminhado = req.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  if (encaminhado) return encaminhado === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function montarCookieSessao(token: string, secure: boolean): string {
  const maxAge = Math.floor(VALIDADE_MS / 1000);
  return `${NOME_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${
    secure ? "; Secure" : ""
  }`;
}

export function montarCookieLimpo(secure: boolean): string {
  return `${NOME_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

/**
 * Guarda no início de handlers protegidos.
 *
 * Sem senha configurada → `null` (libera: nenhuma funcionalidade exige
 * autenticação). Com senha configurada → `401` se não houver sessão válida.
 */
export function exigirSessao(req: Request): Response | null {
  if (!senhaConfigurada()) return null;
  if (!sessaoValida(tokenDaRequisicao(req))) {
    return Response.json({ error: "Autenticação necessária. Entre para continuar." }, { status: 401 });
  }
  return null;
}

/* ---------------- limite de tentativas de login (melhor esforço) ----------------
 * Por instância em memória: após 8 falhas no mesmo IP dentro de 15 minutos,
 * o login é bloqueado até o fim da janela. Em múltiplas réplicas cada uma
 * tem seu contador — reduz força bruta, não é uma garantia distribuída.
 */

const FALHAS_MAX = 8;
const JANELA_MS = 15 * 60 * 1000;
const MAX_TENTATIVAS_RASTREADAS = 1000;
const tentativas = new Map<string, { inicio: number; falhas: number }>();

function podar(agora: number): void {
  if (tentativas.size < MAX_TENTATIVAS_RASTREADAS) return;
  for (const [ip, t] of tentativas) {
    if (agora - t.inicio > JANELA_MS) tentativas.delete(ip);
  }
}

export function loginBloqueado(ip: string, agora: number = Date.now()): boolean {
  const t = tentativas.get(ip);
  if (!t) return false;
  if (agora - t.inicio > JANELA_MS) {
    tentativas.delete(ip);
    return false;
  }
  return t.falhas >= FALHAS_MAX;
}

export function registrarFalhaLogin(ip: string, agora: number = Date.now()): void {
  podar(agora);
  const t = tentativas.get(ip);
  if (!t || agora - t.inicio > JANELA_MS) tentativas.set(ip, { inicio: agora, falhas: 1 });
  else t.falhas += 1;
}

export function limparFalhasLogin(ip: string): void {
  tentativas.delete(ip);
}

export function ipDaRequisicao(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) {
    const primeiro = xf.split(",")[0].trim();
    if (primeiro) return primeiro;
  }
  return "local";
}
