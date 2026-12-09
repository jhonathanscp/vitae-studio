# Desenvolvimento — Vitae Studio

## Pré-requisitos

- **Docker** (recomendado p/ stack completa: api + web + redis + postgres) **ou** local:
  Node 22, npm, Redis 7, PostgreSQL 16, Chromium.
- Sem `.env` obrigatório: a API sobe com defaults (`api/src/config/env.ts`); segredos
  (`JWT_SECRET`/`APP_ENCRYPTION_KEY`) são gerados em `RESOURCES_DIR/.secrets.json` e as
  migrations do PostgreSQL rodam sozinhas no boot. As credenciais de IA são por usuário
  (modal), criptografadas no banco.

## Setup com Docker

```bash
docker compose up --build          # raiz: api + web + redis + postgres
docker compose up -d --build       # background
docker compose down                # volumes preservados (api_resources, redis_data, postgres_data)
```

Portas em dev local vêm de `docker-compose.override.yml` (3000/5173/6379/5432). O `web`
(nginx) faz proxy de `/api/` → `api:3000`; `VITE_API_URL` default de build é `/api`.

## Setup local

```bash
redis-server                                   # terminal 1a
docker compose up -d postgres                  # terminal 1b (ou PG 16 local na DATABASE_URL)
cp api/.env.example api/.env                   # opcional — defaults bastam p/ dev
cd api && npm install && npm run dev           # http://localhost:3000
cd web && npm install && npm run dev           # http://localhost:5173 (DEV: API em localhost:3000)
```

Variáveis (`api/src/config/env.ts`, schema Zod com defaults):

| Variável | Default | Uso |
|---|---|---|
| `API_HOST` / `API_PORT` | `127.0.0.1` / `3000` | listen do Fastify (Docker: `0.0.0.0:3000`) |
| `REDIS_HOST` / `REDIS_PORT` | `127.0.0.1` / `6379` | BullMQ + tasks |
| `DATABASE_URL` | `postgresql://vitae:vitae@127.0.0.1:5432/vitae_studio` | PostgreSQL (Drizzle); Docker usa o serviço `postgres` |
| `JWT_SECRET` / `APP_ENCRYPTION_KEY` | *(gerados)* | segredos de sessão/cripto; ausentes → gerados em `RESOURCES_DIR/.secrets.json` |
| `COOKIE_SECURE` | `false` | marque `true` atrás de HTTPS para o cookie de refresh |
| `DRIZZLE_MIGRATIONS_DIR` | — | override da pasta de migrations em runtime |
| `GEMINI_API_KEY` | `""` | apenas importação legada (`settings.json` antigo) no 1º registro |
| `RESOURCES_DIR` | `resources` (relativo ao CWD) | `.secrets.json` (+ settings legado) — Docker: volume `/app/resources` |
| `PUPPETEER_HEADLESS` | `true` | scraper LinkedIn |
| `PUPPETEER_EXECUTABLE_PATH` | — | Chromium do sistema (Docker: `/usr/bin/chromium`) |
| `LINKEDIN_LOGIN_PAGE`, `LINKEDIN_COOKIES_NAME` | login / `linkedin` | script de autenticação manual |
| `LOG_LEVEL` | `info` | pino |

Web: `VITE_API_URL` (vazio em DEV → `http://localhost:3000`; em build → `/api`).

## Comandos

```bash
# api/
npm run dev            # tsx src/main.ts
npm run typecheck      # tsc --noEmit
npm run build          # typecheck + esbuild → dist/index.js
npm run test:run       # vitest run
npm run lint           # eslint src
npm run authenticate   # cookies LinkedIn (dev, display necessário)
npm run db:generate    # drizzle-kit generate → api/drizzle/*.sql (commitar junto)
npm run db:migrate     # drizzle-kit migrate (manual; no boot a API já migra)

# web/
npm run dev            # vite
npm run typecheck      # tsc --noEmit
npm run build          # tsc + vite build
npm run lint           # eslint .
```

Testes da API moram ao lado do código (`src/**/*.test.ts`, coletados por
`api/vitest.config.ts`): prompts/providers (`application/ai-response/ai-providers.test.ts`),
formatter (`application/formatters/`), pruner A4 (`application/resume/`), parser
(`infrastructure/parser/`), HTTP/settings (`presentation/http/settings.test.ts` —
sobe a app real via `createComposition()` + `createHttpServer()`, com Redis local).
Padrão p/ testar caso de uso sem rede: fake `IAiConfigRepository` + `AiProviderFactory`
real + servidor HTTP mock local aprovando corpos de requisição.

**Lint (obrigatório zerar, sem máscaras):** `npm run lint` termina com **0 erros** nos dois
pacotes; proibido `eslint-disable`/`@ts-ignore`/`@ts-expect-error` (salvo caso inevitável
justificado). Na API a config já roda `typescript-eslint` strict/stylistic sobre `src/`
(incl. testes — fixtures usam interfaces tipadas, ex.: `CapturedChatRequestBody`).
No web, `web/eslint.config.js` cobre `**/*.{js,jsx}` e `**/*.{ts,tsx}` com
`js.configs.recommended` + `tseslint.configs.recommended` + `react-hooks`/`react-refresh`
(o pacote `typescript-eslint` é devDependency). Em React, nada de `setState` síncrono em
efeito: use o padrão de ajuste durante o render ou de montagem sob demanda (modais de IA/import).

## Padrões adotados (Clean Code / Clean Architecture)

- Camadas: `domain → application → infrastructure/presentation` (detalhes em `AGENTS.md` §4–6).
- Casos de uso finos e testáveis; controllers só traduzem HTTP; workers só orquestram.
- Prompt único em `application/prompts/tailor-resume.prompt.ts` (ver `docs/PROMPTS.md`).
- Erros tipados (`domain/errors/`) → handler global `{ error }`; provedor/scraping via `Result`.
- Tipagem estrita, sem `any` novo em fronteiras (usar `unknown` + tipos locais).
- Logs pino estruturados; nunca logar chave de API (o DTO público já mascara).

## Como adicionar um novo provedor de IA

1. **Domínio:** some o tipo a `AIProviderType` e defaults (`DEFAULT_PROVIDER_MODELS/BASE_URLS`)
   em `api/src/domain/ai/ai-provider.types.ts`.
2. **Infrastructure:** crie `api/src/infrastructure/ai/<nome>.provider.ts` implementando
   `IAiProvider` (`completeJson`, `testConnection`, `listModels`). Ele recebe
   `systemPrompt/userPrompt` prontos — não monte prompt de negócio aqui.
   Mapeie erros HTTP p/ `Ai*Error`/`ConfigurationError` (padrão em `ai-errors.ts`).
3. **Factory:** registre o `switch` em `AiProviderFactory.getProvider`.
4. **HTTP:** inclua o valor no enum `aiProviderSchema`
   (`api/src/presentation/http/schemas/settings.schema.ts`) — nada mais muda nas rotas.
5. **Front:** tipo/opções/defaults em `web/src/features/ai-settings/`
   (`settings.service.ts` + `settings-modal.component.tsx`).
6. **Testes:** mock HTTP local (padrão `ai-providers.test.ts`) p/ completeJson/erros
   e lifecycle HTTP (`presentation/http/settings.test.ts`).
7. **Docs:** atualize `AGENTS.md`, `docs/API.md` (provedores) e, se mudar o pipeline, `docs/ARCHITECTURE.md`.

## Como adicionar um endpoint

Schema Zod (`presentation/http/schemas/`) → controller fino → caso de uso
(`application/use-cases/`, via porta se precisar de infra) → registrar em
`createRouter` → testes (unitário do caso de uso + HTTP) → `docs/API.md` + `AGENTS.md`.

## Armadilhas conhecidas

- Rodar a API fora de `api/` muda onde `resources/.secrets.json` é lido/escrito (CWD relativo) — rode de dentro de `api/`.
- Sem PostgreSQL a API não sobe (migrations falham no boot); sem Redis, filas/tasks não funcionam.
- Sem Redis, tasks/settings degradam: settings lê do arquivo, mas filas/tasks não funcionam.
- O scraper espera `main section` da página `/jobs/view/{id}`; mudanças de markup do
  LinkedIn quebram a extração (erro vira task `FAILED` após retries — veja o formatter).
- `npm test` na API é o `vitest` interativo; use `npm run test:run` em CI/terminal.
