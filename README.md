# Calculadora Judicial

Ferramenta web de **atualização do valor da causa e de condenações judiciais**: correção monetária (IPCA), juros de mora (Selic / taxa legal), honorários, pena convencional e as penalidades do art. 523, § 1º, do CPC.

> Ferramenta de apoio — os resultados dependem dos parâmetros informados e do entendimento aplicável ao caso concreto. Confira sempre com a decisão exequenda e, se necessário, com o contador judicial.

![CI](https://github.com/cacferraz/Calculadora-Judicial/actions/workflows/ci.yml/badge.svg)

## Recursos

- **Quatro regimes de juros/correção**: automático (jurisprudência do STJ — Selic até 29/08/2024, IPCA + taxa legal a partir de 30/08/2024), somente Selic, IPCA + taxa legal em todo o período e juros convencionados (simples ou compostos).
- **Memorial de cálculo** mês a mês, com períodos, frações (*pro rata die*), índices e taxas aplicados.
- Honorários percentuais (com escolha de base) ou fixos, custas/despesas, pena convencional e capítulo do cumprimento de sentença (art. 523, §§ 1º e 2º, do CPC).
- Índices do **Banco Central (SGS)** com cache local no Postgres, cache em memória e **base embutida de reserva** (`src/data/*.json`) — o cálculo funciona mesmo sem banco nem internet.
- Salvar/abrir/excluir cálculos (requer Postgres) e imprimir o relatório em PDF pelo navegador.

## Como rodar

```bash
# 1. dependências
npm install

# 2. ambiente (apenas para cálculos salvos / autenticação opcional)
cp .env.example .env
# edite .env: DATABASE_URL (obrigatório p/ salvos) e, se quiser travar
# a instância com login, AUTH_PASSWORD (opcional — ver "Autenticação")

# 3. desenvolvimento
npm run dev
```

O aplicativo inicia **sem banco de dados e sem senha**: os índices vêm da base embutida e são atualizados do BCB quando possível. Sem `DATABASE_URL`, a aba "Cálculos salvos" fica indisponível (o `/api/health` responde `{ ok: false }`). **Nenhuma funcionalidade exige `AUTH_PASSWORD`** — defini-la é que *liga* a autenticação nos endpoints de cálculos salvos.

### Scripts disponíveis

| Script | Descrição |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js (dev, build de produção, servidor) |
| `npm run lint` | ESLint (flat config, `eslint-config-next`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` / `npm run test:watch` | Vitest — testes de regressão do motor de cálculo |
| `npm run db:generate` | Gera migrations Drizzle em `drizzle/` |
| `npm run db:push` | Sincroniza o schema direto no banco (dev) |
| `npm run db:studio` | Drizzle Studio (inspeção do banco) |

### Banco de dados

O banco é opcional em runtime e **obrigatório apenas** para salvar/abrir cálculos e para o cache de índices.

1. `cp .env.example .env` e preencha `DATABASE_URL`.
2. Crie as tabelas: `npm run db:push` (ou `npm run db:generate` + aplicar a migration).
3. `npm run dev` — o Next.js carrega o `.env` automaticamente; o Drizzle Kit também (`dotenv` no `drizzle.config.ts`).

Colunas usadas: `indices` (cache SGS) e `calculos` (cálculos salvos). Os timestamps são `timestamptz` (exibição sem deslocamento de fuso no navegador).

> Nunca commite credenciais reais — `.env` está no `.gitignore`; `drizzle.config.ts` só lê variáveis de ambiente, com fallback local padrão.

## Índices

- Séries SGS/BCB: **Selic acumulada no mês (4390)**, **IPCA (433)** e **IPCA-15 (7478)**.
- Taxa legal mensal (Res. CMN nº 5.171/2024) = Selic do mês anterior − IPCA-15 do mês anterior, com piso zero.
- A Selic do mês corrente é descartada até o fechamento do mês; IPCA ainda não divulgado gera aviso e não é aplicado (o memorial mostra o período sem correção).
- Atualização automática a cada 6 h com cache no banco; base embutida como reserva offline.

## Metodologia (resumo)

- **Até 29/08/2024**: Selic como juros de mora do art. 406 do CC (redação anterior), sem cumular com outro índice (Tema 1.368/STJ).
- **A partir de 30/08/2024** (Lei 14.905/2024): IPCA como correção monetária + juros simples pela taxa legal.
- *Pro rata die* nos meses incompletos (fracionamento composto para correção, simples para juros).
- Contagem: o dia da data-base entra; o dia da data final não (o memorial mostra os períodos exatos).
- Fundamentos legais completos na aba **Fundamentos** do aplicativo.

Testes de regressão em `src/lib/calc.test.ts` travam fórmulas e valores de referência — **rode `npm test` antes de alterar qualquer regra de cálculo**.

## Autenticação (opcional)

Nada no aplicativo **exige** senha: sem `AUTH_PASSWORD`, os cálculos salvos funcionam abertos (uso local/rede confiável). Ao definir `AUTH_PASSWORD` no `.env`, os endpoints `/api/calculos*` passam a exigir **login + cookie de sessão assinado**:

- **Habilitar**: defina `AUTH_PASSWORD` no `.env` (senha forte recomendada: `openssl rand -base64 24`). Opcionalmente `AUTH_SECRET` (chave extra de assinatura dos cookies; se ausente, deriva da senha). **Trocar ou remover a senha invalida todas as sessões** — e removê-la volta a instância ao modo aberto.
- **Sessão**: login em `POST /api/auth/login` define cookie `HttpOnly; SameSite=Lax; Max-Age=30d` (`Secure` em HTTPS). Estado consultável em `GET /api/auth/session`; saída via `POST /api/auth/logout`.
- **Brute force**: após 8 falhas de login do mesmo IP em 15 minutos, `429` até o fim da janela (contador em memória, por instância — melhor esforço, não distribuído).
- **UI**: botão *Entrar* no cabeçalho; a aba *Cálculos salvos* e o botão *Salvar cálculo* mostram o login quando necessário.
- `GET /api/indices?refresh=1` (público) tem cooldown de 60 s por instância contra rajadas.

**Modo aberto (sem `AUTH_PASSWORD`)**: qualquer pessoa que alcance a instância pode listar, criar e excluir os cálculos salvos — use em localhost/rede confiável ou defina a senha.

**Limitação por design (com senha)**: é uma senha única por instância — todos os autenticados veem os mesmos cálculos salvos. Para expor publicamente com isolamento por usuário, acrescente um modelo de contas (tabela `users` + coluna de dono em `calculos`) ou coloque a instância atrás de SSO/reverse proxy com autenticação.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM + PostgreSQL · Zod · Vitest.

## CI

O workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) roda em todo push/PR: `typecheck`, `lint`, `test` e `build` (o build não depende de banco).

## Licença

[MIT](./LICENSE) — © 2026 cacferraz.
