# API REST — Vitae Studio

Base: Fastify 5 + Zod (`fastify-type-provider-zod`). Codes no corpo sempre
`{ "error": string }` para 4xx/5xx (handler global). JSON em tudo.

> **Autenticação:** todas as rotas exceto `GET /`, `POST /auth/register`,
> `POST /auth/login` e `POST /auth/refresh` exigem `Authorization: Bearer <accessToken>`
> (401 sem/inválido/expirado). Tudo é escopado pelo usuário do token — recurso de outro
> usuário responde **404**. O refresh token trafega **somente** no cookie `httpOnly`
> `refreshToken` (7 dias, rotativo).

## Auth

Sessão: `{ "user": { id, name, email, createdAt, updatedAt }, "accessToken": "…" }`
(+ `Set-Cookie: refreshToken=…; HttpOnly; Path=/`).

### `POST /auth/register`
`{ name, email, password }` (senha mín. 8). Cria usuário + currículo padrão vazio e
importa uma única vez a config legada de `settings.json` (se houver).
→ `201` sessão · `409` e-mail em uso · `400` validação.

### `POST /auth/login`
`{ email, password }` → `200` sessão · `401` “Credenciais inválidas.” (genérico p/ não-enumeração).

### `POST /auth/refresh`
Cookie `refreshToken` → rotaciona (revoga o anterior, emite novo cookie) →
`200` sessão · `401` ausente/inválido/expirado/reutilizado (reuso revoga todas as sessões).

### `POST /auth/logout` 🔒
Revoga o refresh do cookie → `204`.

### `GET /auth/me` 🔒
→ `200` usuário público.

## Resumes (currículos do usuário) 🔒

Objeto: `{ id, userId, title, isDefault, data: CVData, theme: StyleConfig,
savedJobs: CuratedJobResume[], createdAt, updatedAt }`.
No registro nasce um “Currículo principal” padrão (`isDefault: true`, vazio).

- `GET /resumes` — lista do usuário (padrão primeiro, depois mais recentes)
- `GET /resumes/:id` — `200` · `404` (inexistente **ou** de outro usuário)
- `POST /resumes` — `{ title?, data, savedJobs? }` → `201` (primeiro vira padrão)
- `PUT /resumes/:id` — `{ title?, data, savedJobs? }` → `200` (`theme` é derivado de `data.style`)
- `DELETE /resumes/:id` — `204`; apagar o padrão promove o próximo mais recente

## Tasks (jobs assíncronos) 🔒

Ciclo de vida: `PENDING → EXTRACTING_LINKEDIN → EXTRACTING_AI → DONE | FAILED`
(o texto e o parse pulam `EXTRACTING_LINKEDIN`). Tasks vivem no Redis por **1h**;
faça polling em `GET /tasks/:id` a cada 1,5–2s até `DONE`/`FAILED`.

`TaskResponse`:

```json
{
  "id": "uuid",
  "status": "PENDING",
  "linkedinJobId": "1234567890",
  "enrichedCV": null,
  "curationResult": null,
  "errorMessage": null,
  "updatedAt": 1750000000000
}
```

- Tailoring (texto **e** LinkedIn) termina com `curationResult` preenchido (objeto
  `TargetedCuration` — ver schema em `api/src/application/schemas/cv.schema.ts`) e `enrichedCV: null`.
- Parse de arquivo termina com `enrichedCV` (CV sem `style`) e `curationResult` nulo/ausente.
- Em `FAILED`, `errorMessage` descreve a causa (scraping, quota, provider, validação).

### `POST /tasks` — tailoring via LinkedIn

Body (o ID é validado como string numérica; extrair o ID da URL é papel do front):

```json
{ "linkedinJobId": "3829017238", "cv": { "...CVData completo (com style)..." } }
→ 201 TaskResponse
```

Fluxo: fila `linkedin-extraction` (scrapeia + normaliza) → fila `gemini-extraction`
(prompt unificado). Erros: `400` validação Zod.

### `POST /tasks/curate` — tailoring por texto da vaga

Body:

```json
{
  "job": {
    "roleTitle": "Engenheira de Software Backend",
    "jobDescription": "Texto integral da vaga (mín. 10 caracteres)…",
    "company": "Opcional"
  },
  "cv": { "...CVData completo (com style)..." }
}
→ 201 TaskResponse
```

### `POST /tasks/parse-resume` — extração de currículo de arquivo

`multipart/form-data`, campo `file` (`.pdf` ou `.txt`, até **5MB**, 1 arquivo).
Texto é extraído no servidor e a IA estrutura o CV (prompt de extração, fora do tailoring).

Erros: `400` sem arquivo · `413` > 5MB · `415` extensão/mime não suportado ·
`422` texto ilegível/curto para extrair · `500` erro interno. Exemplo de corpo: `{ "error": "…" }`.

### `GET /tasks/:id`

`id` deve ser UUID. `200 TaskResponse` | `404 { "error": "Task não encontrada." }`.

### `GET /` — healthcheck

`200 { "ok": true, "message": "Pong!" }` (usado no healthcheck Docker).

## Settings de IA 🔒 (por usuário)

DTO público (nunca contém a chave): `{ isConfigured, provider, model, baseUrl, hasApiKey, apiKeyPreview, updatedAt }`.
A chave é salva criptografada (AES-256-GCM) vinculada ao usuário do token.

### `GET /settings`

Estado atual mascarado. Primeiro acesso sem chave → `isConfigured: false`, `provider: "gemini"`, `hasApiKey: false`.

### `PUT /settings`

```json
{ "provider": "openai-compatible", "apiKey": "sk-…", "model": "gpt-4o-mini", "baseUrl": "http://localhost:20128/v1" }
```

- `provider` ∈ `gemini | openai | openai-compatible`; `model` obrigatório.
- `apiKey` vazio **preserva** a chave salva do mesmo provedor; trocar de provedor sem nova chave → `400`.
- `baseUrl` é obrigatória para `openai-compatible` (se já configurada p/ esse provedor, pode omitir).
- `200` DTO público atualizado | `400 { error }`.

### `POST /settings/test`

Mesmo corpo do PUT (campos opcionais resolvidos contra o salvo). Sempre `200`:

```json
{ "ok": true, "message": "Conexão estabelecida com sucesso usando o modelo \"…\"!", "provider": "openai-compatible", "model": "…" }
```

Falha de conexão vira `ok: false` + `message` amigável (timeout 504, alta demanda 503 etc. são traduzidos).

### `POST /settings/models`

```json
{ "provider": "gemini", "apiKey": "…", "baseUrl": "…" }  →  200 { "models": ["gemini-2.5-flash", "…"] }
```

Gemini lista via SDK (filtra TTS/imagem/embedding…); compatíveis via `GET {baseUrl}/models`
(com fallback `/v1/models`). Erro → `400 { error }`.

## Erros comuns

| Situação | HTTP | `error` (resumo) |
|---|---|---|
| Body inválido (Zod) | 400 | primeira mensagem de validação |
| Sem provedor configurado | — (task `FAILED`) | “Nenhum provedor de IA está configurado…” |
| Scraping LinkedIn falhou após retries | — (task `FAILED`) | “Scraping do LinkedIn falhou definitivamente após N tentativas: …” |
| Quota 429 do provedor | — (retry BullMQ; FAILED na última) | “Limite de requisições…” / “Aguardando retry…” |
| Auth 401/403 no provedor | — (task `FAILED`, sem retry) | “Falha de autenticação (401) no provedor de IA…” |
| Resposta truncada/sem JSON | — (task `FAILED`) | “A resposta da IA veio truncada…” / “…sem objeto JSON válido” |
| Arquivo > 5MB / tipo errado | 413 / 415 | ver parse-resume |

> Observação: falhas de IA/scraping **não** são HTTP — acontecem dentro da task
> assíncrona e são lidas em `GET /tasks/:id` (`status`/`errorMessage`). HTTP só
> cobre validação de entrada, settings e indisponibilidade imediata.
