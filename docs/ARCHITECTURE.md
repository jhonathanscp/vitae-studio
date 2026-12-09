# Arquitetura — Vitae Studio

Este documento descreve a arquitetura **final** do monorepo após a refatoração
Clean/Layered — fiel ao código em `api/src/` e `web/src/`.

## Visão geral

```mermaid
flowchart LR
    subgraph Web["web/ — React 19 (features/*)"]
        Editor["resume-editor<br/>Perfil Mestre"]
        Preview["resume-preview<br/>WYSIWYG A4"]
        TailorUI["ai-tailoring<br/>modais texto/linkedin"]
        SettingsUI["ai-settings<br/>provedor/modelo/chave"]
    end

    subgraph Api["api/ — Fastify + BullMQ + Puppeteer"]
        HTTP["presentation/http<br/>rotas + controllers + Zod"]
        UC["application/use-cases<br/>tailoring unificado"]
        Prompt["prompts/tailor-resume<br/>FONTE ÚNICA"]
        Queue["infrastructure/queue<br/>BullMQ"]
        Scraper["infrastructure/scraper<br/>LinkedIn (só extrai)"]
        Providers["infrastructure/ai<br/>Gemini / OpenAI-compat"]
        Redis[("Redis<br/>tasks + filas BullMQ")]
        PG[("PostgreSQL<br/>users · resumes · ai_configs")]
        Files[("RESOURCES_DIR/.secrets.json")]
    end

    LLM_A((Gemini API))
    LLM_O((OpenAI / 9router))
    LI((linkedin.com/jobs/view))

    Editor --> TailorUI --> HTTP
    SettingsUI --> HTTP
    HTTP --> UC --> Queue
    Queue --> Scraper --> LI
    Scraper -->|HTML bruto| UC
    UC -->|NormalizedJobDescription| Prompt
    Prompt --> Providers
    Providers --> LLM_A
    Providers --> LLM_O
    UC -->|config do usuário| PG
    HTTP -->|auth + resumes| PG
    UC --> Redis
    Files --> Providers
    UC -->|curationResult| HTTP
    Preview -. localStorage (Perfil Mestre) .- Editor
```

## Fluxo unificado de tailoring

Texto colado e LinkedIn convergem para **o mesmo caso de uso e o mesmo prompt**.
A única diferença é a origem da `NormalizedJobDescription`:

```mermaid
sequenceDiagram
    participant UI as Web (ai-tailoring)
    participant API as POST /tasks ou /tasks/curate
    participant Q as BullMQ
    participant W as Workers
    participant UC as TailorResumeFrom*UseCase
    participant P as Prompt unificado
    participant AI as IAiProvider (Strategy)
    participant R as Redis (Task)

    alt Texto colado
        UI->>API: { job: {roleTitle, jobDescription, company?}, cv }
        API->>Q: enqueueAiTailor (fila gemini-extraction)
    else LinkedIn
        UI->>API: { linkedinJobId, cv }
        API->>Q: enqueueLinkedinTailor (fila linkedin-extraction)
        Q->>W: linkedin-tailor worker
        W->>UC: extractJobDescription(id)
        UC->>UC: scrape (Puppeteer) -> formatter HTML→texto
        W->>Q: enqueueAiTailor(normalized)
    end

    Q->>W: ai-tailor worker (EXTRACTING_AI)
    W->>UC: TailorResumeFromText.execute(cv, job)
    UC->>P: CURATION_SYSTEM_PROMPT_EN + buildCurationUserPayload(cv, job)
    P-->>AI: completeJson(schemaKind=curation)
    AI-->>UC: JSON bruto (reparo de JSON)
    UC->>UC: normalizeCuratedResult + poda A4
    UC-->>R: DONE + curationResult
    UI->>API: GET /tasks/:id (polling 1,5–2s)
    API-->>UI: { status: DONE, curationResult }
```

O parse de arquivo é um fluxo **separado** (prompt próprio de extração, resultado em
`enrichedCV`) e não passa pelo tailoring — ver `docs/PROMPTS.md`.

## Autenticação e multi-tenancy

- **Access token** JWT HS256 curto (15min) só em memória no front; **refresh token** opaco em
  cookie `httpOnly` (hash SHA-256 no PG, rotação a cada uso, reuso de revogado revoga todas as sessões).
- Hook global `authenticate` protege tudo exceto `GET /`, `/auth/register|login|refresh`;
  controllers pegam `request.user.id` e os casos de uso recebem `userId` (payloads BullMQ inclusive).
- Leitura alheia de task/currículo é **404** (não vaza existência); jobs legados sem `userId` falham limpos.
- Senhas: scrypt+salt (`PasswordHasher`); chave de IA: AES-256-GCM por usuário (`CryptoService`);
  segredos de boot via `SecretsBootstrap` (env > `RESOURCES_DIR/.secrets.json` gerado/persistido).
- Currículos: tabela `resumes` (`data` CVData + `theme` espelhando `style` + `saved_jobs` com as bagagens);
  registro cria o currículo padrão vazio e importa uma única vez o `settings.json` legado (depois remove o arquivo).

## Backend (`api/src/`) — Clean/Layered

Dependências apontam para dentro; `composition.ts` é o único lugar que instancia concretos.

| Camada | Responsabilidade | Exemplos |
|---|---|---|
| `domain/` | tipos puros, erros (`ApplicationError` → `Ai*`, `Scraping*`, `Validation*`, `Configuration*`) e **portas** | `CVData`, `NormalizedJobDescription`, `IAiProvider`, `IJobScraper`, `IAiConfigRepository`, `ITaskRepository`, `ITaskEnqueuer` |
| `application/` | casos de uso e regras puras; sem SDK/Redis/Fastify | `TailorResumeFromTextUseCase`, `TailorResumeFromLinkedInUseCase`, `ParseResumeUseCase`, `ManageAiConfigUseCase`, `TaskLifecycleService`, formatter do LinkedIn, normalizadores, reparo de JSON, pruner A4, `cleanJobDescription` |
| `infrastructure/` | adaptadores: IA, scraper, filas, persistência, parser | `GeminiProvider`, `OpenAiCompatibleProvider`, `AiProviderFactory`, `LinkedinScraper`, `QueueManager` + workers finos, `AiConfigRepository`, `RedisTaskRepository` |
| `presentation/http/` | HTTP fino: rotas, controllers, schemas Zod, error handler global | `createRouter`, `TaskController`, `SettingsController`, `registerErrorHandler` |
| `config/` + `shared/` | env Zod, logger pino, `Result<T,E>` | `config/env.ts`, `shared/logger.ts` |

Decisões relevantes:

- **Strategy + Factory para IA:** `IAiProvider.completeJson({systemPrompt, userPrompt, config, schemaKind})`
  + `testConnection`/`listModels`. Gemini usa `responseSchema` nativo por `schemaKind`;
  OpenAI-compat usa `json_object`. Temperature: tailoring `0.3`, extração `0.1`.
  Não há `if (provider === …)` fora da factory e da resolução de config/defaults.
- **Prompt fora dos providers:** quem monta system/user é a camada `application`.
  Providers só transportam texto e devolvem JSON reparado.
- **Workers finos:** apenas orquestram status da task + caso de uso + enqueue.
  Recuperação (quota) vs. irrecuperável fica em `infrastructure/queue/workers/worker-error.ts`.
- **Nomes de fila preservados** (`linkedin-extraction`, `gemini-extraction`) para não
  orfanar jobs retidos; payload legado sem `kind` é aceito só para escoar jobs antigos.
- **Settings em duas camadas:** `AiConfigRepository` persiste (Redis → arquivo → env
  `GEMINI_API_KEY`); `ManageAiConfigUseCase` resolve credenciais/defaults, mascara a chave
  no DTO público e delega test/list ao provedor.
- **Erros:** Result nas fronteiras de provedor/scraping; exceções `ApplicationError`
  serializadas pelo handler global como `{ error }` com `statusCode` próprio.

## Frontend (`web/src/`) — features

| Feature | Contém |
|---|---|
| `resume-editor/` | formulários do Perfil Mestre (`useCVState`, `deriveTargetedCV`, localStorage) |
| `resume-preview/` | preview A4 por seção (WYSIWYG) |
| `ai-tailoring/` | `CurateJobModal` (texto) e `LinkedInTailorModal` (link), ambos consumindo `curationResult`; hooks `useCurateJob`/`useLinkedinTailor` sobre o polling único |
| `ai-settings/` | modal de provedor/modelo/chave (onboarding) + `useSettings` |
| `resume-import/` | upload PDF/TXT → `extractedCV` |
| `ats-check/` | validação ATS 100% local (sem backend) |

Compartilhado: `components/ui/` (Modal/Navbar/BaggageMenu/ResumeSwitcher — seletor customizado de currículos salvos na breadcrumb, sem `<select>` nativo; exclusão via `DELETE /resumes/:id` com confirmação no Modal do App e proteção do último currículo), `services/http-client.ts`
(axios único + `ApiError`), `services/task.service.ts`, `hooks/use-task-polling.hook.ts`
(cria task → GET intercalado até DONE/FAILED), `types/`, `utils/` (pruner A4 espelho web,
`extractLinkedinJobId`).

**Design system (Tailwind v4 buildado + Vanilla CSS):** pipeline via `@tailwindcss/vite`
(sem CDN, **sem preflight** — só `theme.css`+`utilities.css` em `styles/tailwind.css`;
`@theme` mapeia os tokens abaixo para utilities como `bg-brand`, `font-mono`, `shadow-sheet`).
Tokens semânticos em `web/src/styles/tokens.css`
(superfícies em camadas, marca roxa `--brand`, bordas, raios `10/12/16`, sombras tingidas,
escala tipográfica/espaço 4px) mapeados para os aliases legados `--db-*` em `index.css` —
os CSS de feature continuam usando `--db-*`. A folha A4 (`cv-preview`) usa só o
`accentColor` do tema do usuário; tokens do chrome não vazam para a folha nem para o
`@media print`. Mobile-first: `<1024px` o workspace vira tela única com segmentado
**Editar|Prévia** (`.mobile-view-toggle`), alvos ≥44px e prévia escalada pela largura;
desktop mantém o split com divisor arrastável. Os dois modais de IA compartilham abas
**Texto|LinkedIn** e stepper de etapas (`tailor-shared.component.tsx`).

> O pruner A4 existe nos dois pacotes por desenho: o backend calibra a curadoria
> (`application/resume/`) e o front recalibra ao editar/toggar itens (`web/src/utils/`).
> Mudanças no algoritmo devem ser avaliadas dos dois lados.

## Persistência

- **Tasks:** Redis `tasks:{id}` JSON, TTL **1h** uniforme (também no fluxo LinkedIn),
  updates com `KEEPTTL`. Campos: `status`, `linkedinJobId` (discriminador histórico),
  `jobTitle/jobDescription` normalizados, `cv`, `curationResult`, `enrichedCV` (só parse), `errorMessage`.
- **Credenciais:** arquivo `settings.json` em `RESOURCES_DIR`
  (Docker: volume `api_resources:/app/resources`; dev local: `api/resources/`) + Redis `settings:app`.
- **Failures BullMQ:** `removeOnFail: false` (retém para inspeção), `removeOnComplete: true`.

## O que foi removido na refatoração

Prompts legados do LinkedIn (Gemini por HTML cru e ATS-diff do OpenAI-compat), o
`extractJobInfoWithGemini` (TODO morto), singletons globais `factory.ts` (`getGeminiClient`,
`getTaskService`…), `util/puppeteer|util|constants`, tipos globais duplicados e o
dispatch manual de provedor repetido em três funções. Ver `git log`/diff da refatoração.
