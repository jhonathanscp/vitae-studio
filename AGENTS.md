# AGENTS.md — Vitae Studio

Guia operacional para agentes de IA (OpenCode e afins) trabalharem neste repositório
sem quebrar arquitetura, contratos ou invariantes de domínio. **Leia antes de alterar qualquer arquivo.**

## 1. Resumo do projeto

Vitae Studio é um monorepo de construção/otimização de currículos com IA:

- **Frontend** (`web/`): React 19 + TypeScript + Vite + **Tailwind CSS v4 buildado** (`@tailwindcss/vite`, **proibido CDN**) sobre tokens semânticos em `styles/tokens.css`.
  Editor de Perfil Mestre + preview WYSIWYG A4 em tempo real, sidebar drag-to-resize,
  temas, importação JSON/PDF/TXT, validação ATS local, impressão via `@media print`.
- **Backend** (`api/`): Node.js 22 + TypeScript + Fastify 5 (Zod via `fastify-type-provider-zod`),
  filas Redis/BullMQ, PostgreSQL 16 + Drizzle ORM, scraping LinkedIn com Puppeteer Stealth
  (`puppeteer-cluster`), provedores de IA Google Gemini, OpenAI e gateways compatíveis (ex.: OpenAPI/9router).
- **Auth multi-tenant**: acesso JWT (15min, só em memória no front) + refresh token opaco em
  cookie httpOnly (hash SHA-256 no PG, rotação com revogação em reuso). Sem login, nada abre.
- **Persistência**: usuários/currículos/configs de IA no PostgreSQL; tasks em Redis (`tasks:{id}`, TTL 1h);
  chaves de IA criptografadas (AES-256-GCM) por usuário. Segredos (`JWT_SECRET`/`APP_ENCRYPTION_KEY`)
  via env ou gerados em `RESOURCES_DIR/.secrets.json` no boot.
- **Docker**: um único `Dockerfile` multi-target na raiz + `docker-compose.yaml`
  (+ `docker-compose.override.yml` que expõe as portas 3000/5173/6379/5432 em dev local).

O fluxo central é **uma única bagagem criada por vaga** ("tailoring"): dado o Perfil Mestre
e a descrição de uma vaga (texto colado **ou** link do LinkedIn), a IA devolve uma
`TargetedCuration` calibrada para 1 página A4, sem inventar experiências.

## 2. Mapa do repositório

```
api/src/
  main.ts                  composition root + workers + HTTP (entry do esbuild)
  composition.ts           único lugar que instancia implementações concretas
  config/env.ts            schema Zod das variáveis de ambiente
  shared/                  logger (pino), Result<T,E>
  domain/                  tipos, erros e portas (interfaces) — sem dependência de infra
    resume/                CVData, TargetedCuration, ItemCuration
    jobs/                  NormalizedJobDescription, ScrapedJobData
    ai/                    AIProviderType, defaults, AppSettings/DTOs, normalizeBaseUrl
    tasks/                 Task, TaskStatus, TaskResponseDTO
    errors/                ApplicationError e subclasses (Ai*, Scraping*, Validation*, Configuration*)
    ports/                 IAiProvider, IAiProviderFactory, IJobScraper, IAiConfigRepository,
                           ITaskRepository, ITaskEnqueuer
  application/             casos de uso (sem framework, sem Redis/BullMQ/SDKs)
    prompts/               tailor-resume.prompt.ts (ÚNICO prompt de tailoring), extract-resume.prompt.ts
    formatters/            LinkedIn HTML -> NormalizedJobDescription (puro, testado)
    use-cases/             TailorResumeFromText, TailorResumeFromLinkedIn, ParseResume,
                           ManageAiConfig, TaskLifecycleService, auth/*, resumes/*
    ai-response/           reparo de JSON (extractJsonFromText), normalizadores, testes de provider
    resume/                a4-density-pruner (estimativa/poda A4 determinística)
    text/                  cleanJobDescription (HTML/texto -> texto limpo)
    schemas/               cv.schema (Zod de CV/curation, compartilhado com presentation)
  infrastructure/          adaptadores concretos
    ai/                    GeminiProvider, OpenAiCompatibleProvider, AiProviderFactory,
                           openai-chat.client (transporte/fallbacks), ai-errors, schemas Gemini
    database/              schema Drizzle (users/refresh_tokens/resumes/user_ai_configs), client pg, migrate (boot)
    security/              SecretsBootstrap, PasswordHasher (scrypt), TokenService (JWT+refresh), CryptoService (AES-GCM)
    scraper/               LinkedinScraper (extração) + puppeteer-cluster (Stealth)
    queue/                 QueueManager BullMQ + workers finos (linkedin-tailor, ai-tailor)
    storage/               repositórios Drizzle (users/refresh/resumes/ai-config), fonte legada settings.json, RedisTaskRepository
    parser/                file-validator, text-extractor (unpdf p/ PDF)
  presentation/http/       Fastify: create-http-server, router, controllers, schemas Zod, error-handler
  scripts/authenticate.ts  coleta manual de cookies do LinkedIn (dev local com display)

web/src/
  main.tsx, index.css      entry + CSS global (inclui @media print — NÃO quebrar)
  styles/tokens.css        design tokens semânticos (superfícies/marca/roxo/raios/sombras) — fonte visual do chrome
  styles/tailwind.css      Tailwind v4 (theme+utilities, SEM preflight) mapeando os tokens acima
  app/                     App.tsx (composição das telas/modais) + query-provider.tsx (React Query)
  features/
    auth/                  tela login/cadastro, AuthContext (sessão em memória + refresh silencioso)
    resume-editor/         formulários do Perfil Mestre + estado (useCVState) + persistência na nuvem (useResumePersistence, debounce)
    resume-preview/        preview WYSIWYG A4 por seção
    ai-tailoring/          modais de vaga por texto/linkedin + hooks (useCurateJob, useLinkedinTailor)
    ai-settings/           modal de provedor/chave/modelo + useSettings + settings.service
    resume-import/         modal de upload PDF/TXT + useResumeUpload
    ats-check/             modal ATS local + ats-validator.service
  components/ui/           Modal, Navbar, BaggageMenu (bagagens salvas),
                           ResumeSwitcher (currículos salvos na breadcrumb: troca,
                           criação e exclusão com confirmação; último currículo protegido)
  hooks/                   use-task-polling (polling único de jobs), use-sidebar-resize, use-modal-state
  services/                http-client (axios único + ApiError), task.service (endpoints /tasks)
  types/                   cv.model, task.types, ats.model, global.d.ts (Result)
  utils/                   a4-density-pruner (espelho web), linkedin-url (extractLinkedinJobId)
  constants/               sample-data
```

Detalhes em `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/PROMPTS.md`, `docs/DEVELOPMENT.md`.

## 3. Comandos oficiais

Raiz (Docker, recomendado):

```bash
docker compose up --build        # web :5173, api :3000, redis :6379 (override)
docker compose up -d --build     # idem, em background
```

API (`cd api`):

```bash
npm run dev          # tsx src/main.ts (porta API_PORT, default 3000)
npm run typecheck    # tsc --noEmit
npm run build        # tsc --noEmit && esbuild -> dist/index.js
npm run start        # node dist/index.js
npm run test:run     # vitest run (coleta apenas src/**/*.test.ts)
npm run lint         # eslint src
npm run authenticate # cookies manuais do LinkedIn (dev, requer display)
npm run db:generate  # gerar migration Drizzle (api/drizzle/)
npm run db:migrate   # aplicar migrations (no boot da API elas rodam sozinhas)
```

Web (`cd web`):

```bash
npm run dev          # vite (http://localhost:5173; usa http://localhost:3000 se VITE_API_URL vazio em DEV)
npm run typecheck    # tsc --noEmit
npm run build        # tsc --noEmit && vite build
npm run lint         # eslint . (cobre .js/.jsx e .ts/.tsx — typescript-eslint + react-hooks)
npm run preview      # vite preview
```

### REBUILD OBRIGATÓRIO (Tailwind CSS)
A cada modificação nos arquivos do frontend (`web/`), SEMPRE execute
`cd web && npm run build` para garantir que as novas classes e o CSS final do
Tailwind v4 sejam compilados e atualizados — especialmente antes de testar no
navegador ou subir no Docker (reforça o invariante 11).

Pré-requisitos locais: Node 22 (mesma major dos Dockerfiles), Redis 7 em `REDIS_HOST:REDIS_PORT`,
PostgreSQL 16 em `DATABASE_URL` (default `postgresql://vitae:vitae@127.0.0.1:5432/vitae_studio`)
e Chromium para o scraper (`PUPPETEER_EXECUTABLE_PATH`, default de dev `/usr/bin/chromium`).

## 4. Fronteiras arquiteturais (regras de dependência)

### API — dependências apontam para dentro

- `domain/` não importa nada de `application/`, `infrastructure/` ou `presentation/`.
  Só tipos puros, erros e interfaces (`domain/ports/`).
- `application/` importa `domain/` e as **portas** (interfaces). Nunca BullMQ, ioredis,
  SDKs de IA, Fastify ou `presentation/http/schemas` (schemas Zod de CV moram em
  `application/schemas/cv.schema.ts` justamente para isso).
- `infrastructure/` implementa as portas e pode importar `domain/` + `application/`
  (ex.: formatter, normalizadores). É o único lugar com SDKs/Redis/Puppeteer.
- `presentation/http/` traduz HTTP <-> casos de uso. Controllers são finos: pegam o body
  validado, chamam o caso de uso/serviço e respondem. Sem regra de negócio, sem SDK, sem Redis.
- `composition.ts` é o **único** composition root: instancia Redis, repositórios, factory,
  scraper, filas, casos de uso e controllers. Nada de singletons globais/`getX()` espalhados;
  workers recebem dependências por closure na composição.

### Web — features importam para dentro/fora claramente

- `features/<feature>/hooks` falam com `services/`; componentes JSX não chamam `apiClient` direto.
- Comunicação HTTP compartilhada: `services/http-client.ts` (único axios) +
  `services/task.service.ts` (endpoints `/tasks`) + `features/ai-settings/services/settings.service.ts` (`/settings`).
- Polling de qualquer job assíncrono usa `hooks/use-task-polling.hook.ts`. **Não crie novo loop de polling.**
- Tipos compartilhados ficam em `types/` (`cv.model.ts`, `task.types.ts`). Não duplique `CVData`.
- CSS Vanilla acompanha o componente (mesmo nome, pasta da feature). Não restilize telas ao mover arquivos.

## 5. Invariantes críticos (NUNCA violar)

1. **Prompt único de tailoring.** Todo tailoring (texto colado OU LinkedIn, qualquer provedor)
   passa por `api/src/application/prompts/tailor-resume.prompt.ts`
   (`CURATION_SYSTEM_PROMPT_EN` + `buildCurationUserPayload`). Não duplique, não resuma e não
   "melhore" trechos ao acaso: o conteúdo atual foi calibrado (DeepSeek cache, `_ats_mapping`,
   De-Para, XYZ/STAR, 1ª pessoa, orçamento A4) e é coberto por testes de substring em
   `api/src/application/ai-response/ai-providers.test.ts`. Mudança de prompt exige rodar esses testes.
2. **LinkedIn = só extração + normalização.** `infrastructure/scraper/linkedin.scraper.ts`
   apenas extrai HTML/título/empresa. A conversão para o formato do prompt é
   `application/formatters/linkedin-job.formatter.ts` (puro/testado). O scraper **nunca** chama IA.
   Os prompts legados (`ENRICHMENT_GEMINI_PROMPT`, ATS-diff) foram **removidos** — não os recrie.
3. **Contrato unificado de resposta.** Tailoring termina `DONE` com `curationResult`
   (`TargetedCuration`) e `enrichedCV: null`, tanto no texto quanto no LinkedIn.
   `enrichedCV` só é preenchido pelo parse de arquivo (`POST /tasks/parse-resume`),
   que usa prompt próprio (`extract-resume.prompt.ts`) e **não** é tailoring.
4. **Persistência de credenciais.** Nunca trate `RESOURCES_DIR` como opaco/altere o caminho:
   em Docker ele é o volume `api_resources:/app/resources`; em dev local é `api/resources/`
   (relativo ao CWD — rode a API de dentro de `api/`). A config de IA é **por usuário** no
   PostgreSQL (`user_ai_configs`, chave AES-256-GCM); `GET /settings` **nunca** devolve a chave.
   O `settings.json` global legado só é lido para importação única no registro do 1º usuário
   (depois é removido). Segredos de sessão/chave ficam em env ou `RESOURCES_DIR/.secrets.json`
   (nunca commitar nem assar na imagem — ver `.dockerignore`).
5. **Nomes das filas BullMQ preservados**: `linkedin-extraction` e `gemini-extraction`.
   Payloads carregam `userId`; jobs legados sem dono (pré-auth) falham com erro claro —
   nunca execute job sem usuário nem use config global como fallback.
6. **Status da task** (contrato com o front): `PENDING -> EXTRACTING_LINKEDIN -> EXTRACTING_AI -> DONE|FAILED`.
   O parse/tailoring por texto pula `EXTRACTING_LINKEDIN`. Tasks no Redis têm TTL de 1h.
7. **Print/PDF**: `@media print` vive em `web/src/index.css`. Não remova nem mova sem garantir
   o mesmo resultado (folha A4 limpa, UI oculta). Preview WYSIWYG e sidebar drag-to-resize idem.
8. **Zero-config**: primeiro acesso sem provedor abre o modal de onboarding
   (`sessionStorage vitae_studio_onboarding_dismissed`). Não exija `.env` para a stack subir via Docker.
9. Erros de domínio são `ApplicationError` (com `code`/`statusCode`) e o `error-handler` global
   do Fastify os serializa como `{ "error": "..." }` (401 `UnauthorizedError`, 403 `ForbiddenError`,
   409 `ConflictError`). Não crie formatos de erro ad-hoc por rota.
10. **Isolamento multi-tenant.** Toda task/currículo/config carrega `userId` (payloads BullMQ
    inclusive) e só é acessível pelo dono — leitura alheia é 404. Jobs legados sem `userId`
    falham na hora com erro claro; nunca use config global como fallback.
11. **Tailwind buildado + isolamento do A4.** UI usa Tailwind v4 via `@tailwindcss/vite`
    (proibido `cdn.tailwindcss.com`); o entry importa só `theme.css`+`utilities.css`
    (**sem preflight**). É proibido aplicar utilities/reset dentro de `.cv-preview-sheet`
    e alterar `@media print`/temas da folha sem gerar PDF de comparação. **Rebuild
    obrigatório:** a cada mudança de código/estilo do front, rode `cd web && npm run build`
    antes de validar no navegador ou encerrar a etapa.

## 6. Convenções

- TypeScript estrito (`strict: true`) nos dois pacotes; **`npm run lint` deve terminar com
  0 erros nos dois pacotes** e **proibido** mascarar com `eslint-disable`/`@ts-ignore`/
  `@ts-expect-error` (exceção: caso inevitável com justificativa curta no comentário).
  Fronteiras de JSON usam `unknown` + narrowing/tipos locais (`JsonRecord`, interfaces de
  payload nos testes); caracteres de controle são removidos por code point, não por regex literal.
- Funções curtas, responsabilidade única; casos de uso testáveis sem HTTP/Redis (fake repository +
  `AiProviderFactory` real, como em `ai-providers.test.ts`).
- Erros esperados de provedor/scraping retornam `Result<Erro, Dado>` nas fronteiras;
  erros de validação/configuração sobem como exceções tipadas tratadas pelo error-handler.
- Nomes: arquivos kebab-case; domínio em inglês nos identificadores (`TailorResumeFromTextUseCase`),
  textos de UI/erros voltados ao usuário em PT-BR.
- Logs estruturados com pino (`shared/logger.ts`): `logger.info(obj, "mensagem")`.

## 7. Como estender

**Novo provedor de IA** (passo a passo completo em `docs/DEVELOPMENT.md`):
1. `AIProviderType` + defaults em `domain/ai/ai-provider.types.ts`.
2. Classe em `infrastructure/ai/` implementando `IAiProvider`
   (`completeJson`, `testConnection`, `listModels`) — sem montar prompt de negócio.
3. Registrar no `switch` de `AiProviderFactory`; enum Zod em `presentation/http/schemas/settings.schema.ts`;
   tipo/opções no front (`features/ai-settings/services/settings.service.ts` + modal).
4. Testes com mock HTTP local (padrão de `ai-providers.test.ts`) e settings (padrão de `settings.test.ts`).

**Nova rota**: schema Zod -> controller fino -> caso de uso -> `router.ts` -> testes -> docs (§8).

## 8. regra de atualização contínua (OBRIGATÓRIA)

Sempre que você adicionar/alterar **rotas, provedores, comandos, variáveis de ambiente,
contratos de task/resposta ou decisões arquiteturais**, atualize **neste mesmo PR**:

- este `AGENTS.md` (mapa, comandos, invariantes), e
- os arquivos afetados em `docs/` (`API.md` para endpoints, `ARCHITECTURE.md` para fluxos/camadas,
  `PROMPTS.md` para qualquer mudança em `application/prompts/`, `DEVELOPMENT.md` para setup/comandos),
- e o `README.md` se a experiência de uso/quickstart mudar.

Valide antes de terminar: caminhos e comandos citados existem (`npm run` scripts conferidos).

## 9. Dívida técnica conhecida (não confundir com regressão)

- Lint zerado nos dois pacotes (regra em §6). No web, `eslint.config.js` cobre
  `**/*.{js,jsx}` (regras JS/React) e `**/*.{ts,tsx}` (`typescript-eslint` recommended + React/Hooks).
  Modais de IA/importação são montados sob demanda no `App.tsx` (estado fresco a cada abertura) —
  não volte a resetar estado de formulário via `useEffect`.
- UI: tokens em `web/src/styles/tokens.css` (aliases `--db-*` em `index.css` mantêm os CSS
  de feature). Mobile `<1024px` usa o segmentado Editar|Prévia (`.mobile-view-toggle`);
  alvos de toque ≥44px. Não vazar tokens/temas do chrome para a folha A4 nem para o print.
  Navbar em 2 zonas simétricas (primária: marca/contexto/conta/imprimir; faixa de ações);
  LinkedIn **só** pelo menu de Bagagens (sem botão duplicado na navbar).
- O pruner de densidade A4 existe dos dois lados (`api application/resume/` e
  `web utils/`) por desenho (backend calibra a curadoria; front recalibra ao editar) — mudanças
  no algoritmo devem ser avaliadas nos dois lugares.
- `util/` legado de cookies/constantes foi removido; use `config/env.ts` e `scripts/authenticate.ts`.
