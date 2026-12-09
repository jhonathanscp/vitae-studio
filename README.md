# Vitae Studio — Construtor de Currículos & AI Tailoring

Monorepo para criar, adaptar e calibrar currículos profissionais em **1 página A4**, com
**contas de usuário e currículos salvos na nuvem** (PostgreSQL, isolados por usuário):
você mantém um **Perfil Mestre** e a IA gera uma “bagagem” sob medida para cada vaga —
por **descrição colada** ou por **link do LinkedIn** — com o **mesmo prompt unificado**,
qualquer que seja o provedor (**Google Gemini**, **OpenAI** ou gateway **OpenAPI/9router**).
Sua chave de IA é criptografada e fica vinculada à sua conta.

![Vitae Studio Preview](./web/preview.gif)

## Quickstart (Docker — recomendado)

Pré-requisito: Docker + Docker Compose.

```bash
docker compose up --build
```

- Frontend: http://localhost:5173
- API: http://localhost:3000
- Redis: `6379` · PostgreSQL: `5432` (expostos apenas pelo `docker-compose.override.yml` de dev local)

**Zero-config:** sem `.env` manual. Crie sua conta na tela inicial; o PostgreSQL sobe
no compose, as migrations rodam sozinhas no boot da API e os segredos de sessão/chave
(`JWT_SECRET`/`APP_ENCRYPTION_KEY`) são gerados e persistidos no volume
`api_resources` (`/app/resources/.secrets.json` dentro do volume).

## Desenvolvimento local (sem Docker)

Pré-requisitos: Node 22, Redis 7 + PostgreSQL 16 rodando (`DATABASE_URL`), Chromium p/ scraping.

```bash
redis-server                      # terminal 1
cd api && npm install && npm run dev   # terminal 2 — http://localhost:3000
cd web && npm install && npm run dev   # terminal 3 — http://localhost:5173
```

Detalhes, variáveis de ambiente e comandos: [`docs/DEVELOPMENT.md`](./docs/DEVELOPMENT.md).

## Estrutura do monorepo

```
web/   React 19 + TypeScript + Vite + CSS Vanilla
       editor WYSIWYG A4, sidebar drag-to-resize, temas, @media print,
       modais de IA/settings/upload ATS (features/*)
api/   Node.js + TypeScript + Fastify + Zod + PostgreSQL/Drizzle
       Clean Architecture: domain / application / infrastructure / presentation
       auth JWT+cookie, BullMQ+Redis, Puppeteer Stealth (LinkedIn), Strategy de provedores de IA
docs/  arquitetura, API, prompts e desenvolvimento
AGENTS.md  guia operacional (arquitetura, invariantes e como estender)
```

## Como o tailoring com IA funciona

Texto da vaga **ou** link do LinkedIn → fila Redis/BullMQ →
(scraping + formatter, só no LinkedIn) → **prompt unificado**
`api/src/application/prompts/tailor-resume.prompt.ts` → provedor configurado →
`TargetedCuration` (1 página A4) → polling no frontend → nova bagagem.
O scraper nunca chama IA; ele só extrai e normaliza o texto da vaga.

## Documentação

- [`AGENTS.md`](./AGENTS.md) — regras para agentes de IA trabalharem no repo
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — camadas, diagramas Mermaid e decisões
- [`docs/API.md`](./docs/API.md) — endpoints, exemplos e ciclo de status das tasks
- [`docs/PROMPTS.md`](./docs/PROMPTS.md) — estratégia do prompt unificado
- [`docs/DEVELOPMENT.md`](./docs/DEVELOPMENT.md) — setup, comandos e como adicionar um provedor

## Comandos principais

```bash
# api/  — npm run dev | build | typecheck | lint | test:run
# web/  — npm run dev | build | typecheck | lint
```
