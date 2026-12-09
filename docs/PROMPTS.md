# Prompts de IA — estratégia e cuidados

## Regra de ouro

**Existe um único prompt de tailoring** e ele mora em:

```
api/src/application/prompts/tailor-resume.prompt.ts
  CURATION_SYSTEM_PROMPT_EN   (system, 100% estático em inglês)
  buildCurationUserPayload(cv, job)  (user dinâmico)
  buildTailorResumePrompt(cv, job)   (system + user concatenados)
```

Texto colado e LinkedIn, Gemini e OpenAI-compat — **todos** passam por aí,
montados em `TailorResumeFromTextUseCase`. Nenhum outro arquivo pode montar,
copiar ou resumir esse prompt. Os prompts legados do LinkedIn (HTML cru no
Gemini e ATS-diff no OpenAI-compat) foram removidos na refatoração unificada.

## Entrada do prompt (variáveis)

`buildCurationUserPayload(cv, job)` recebe:

- `job: NormalizedJobDescription` — `{ roleTitle, jobDescription, company? }`
  - Texto: valores do formulário (front) — `jobDescription` é higienizada com
    `cleanJobDescription(texto, Infinity)` antes (sem pré-corte).
  - LinkedIn: saída de `formatScrapedLinkedinJob` (título/empresa do DOM/HTML +
    descrição limpa integral). Nunca HTML cru.
- `cv: CVData` — Perfil Mestre completo; o payload projeta um subconjunto enxuto
  com IDs explícitos (personal básico, objective, experience, projects, education,
  certificates, skills, languages) para correspondência 1:1.

O system prompt exige como **primeira chave** do JSON um bloco interno
`_ats_mapping` (planejamento ATS), que o backend:
1. usa só para diagnóstico/log,
2. **remove** antes de persistir (`normalizeCuratedResult`),
3. e entrega ao front um `TargetedCuration` limpo
   (`matchScore`, keywords, `tailoredTitle/Objective`, mapas por ID com
   `included`/`relevanceScore`/`tailoredDescription`, `selectedSkills`).

Características preservadas do prompt (não “simplificar” ao editar):
system estático em inglês (context caching DeepSeek), saída em pt-BR 1ª pessoa,
tradução semântica De-Para, bullets XYZ/STAR de ~180–260 chars, regra “sem aspas
em tecnologia”, consistência objetivo↔itens incluídos, anti-alucinação,
preservação de IDs e orçamento de 85–95% de 1 página A4 (3–4 bullets na principal,
2–3 nas secundárias, 2 projetos, 12–16 skills).

## Provedores e o prompt

Quem chama é sempre o caso de uso (`completeJson` da Strategy):

| Provedor | Como recebe | Temperatura |
|---|---|---|
| Gemini | `system + "\n\n" + user`, `responseSchema` nativo conforme `schemaKind: "curation"` | — (default do modelo) |
| OpenAI-compat | `messages[{system},{user}]`, `response_format: json_object` (com fallback de remoção em gateways estritos) | `0.3` |

O reparo de JSON (`application/ai-response/json-repair.ts`) tolera cercas de
código, `<think>`, vírgulas finais, aspas não escapadas e truncamento
(rejeitado no tailoring via `rejectTruncated`).

## Prompt de extração (fluxo separado, não é tailoring)

`api/src/application/prompts/extract-resume.prompt.ts`
(`RESUME_EXTRACTION_SYSTEM_PROMPT_EN` + `buildResumeExtractionUserPayload`) é usado
**somente** por `POST /tasks/parse-resume` (arquivo PDF/TXT → CV estruturado,
resultado em `enrichedCV`). Temperatura `0.1`, `schemaKind: "extracted-cv"`.
Não o use para adaptar currículo a vaga.

## Como evoluir um prompt com segurança

1. Edite **só** o arquivo-fonte em `application/prompts/`.
2. Não altere nomes exportados (`CURATION_SYSTEM_PROMPT_EN`,
   `buildCurationUserPayload`, `JobCurationInput`) sem atualizar os usos
   (`TailorResumeFromTextUseCase`, schemas Gemini, testes).
3. Rode os testes de padrão: `cd api && npm run test:run`
   (`src/application/ai-response/ai-providers.test.ts` verifica substrings
   obrigatórias dos dois prompts, _ats_mapping, XYZ, no-quotes, pt-BR, tamanhos).
4. Se mudar o formato de saída esperado, ajuste em conjunto:
   `normalizeCuratedResult`/`normalizeExtractedCV`, schemas Zod/Gemini e o front.
5. Atualize este documento e o `AGENTS.md` (ver regra de atualização contínua).
