import { describe, it, expect } from "vitest";
import http from "node:http";
import { cleanJobDescription } from "../text/text-sanitizer";
import { extractJsonFromText } from "./json-repair";
import {
    extractRawContentFromChoice,
    getCompletionMaxTokens,
    isReasoningModelName,
    resolveFallbackMaxTokens,
    REASONING_MODEL_MAX_TOKENS,
    STANDARD_MODEL_MAX_TOKENS
} from "../../infrastructure/ai/openai-chat.client";
import { OpenAiCompatibleProvider } from "../../infrastructure/ai/openai-compatible.provider";
import { AiProviderFactory } from "../../infrastructure/ai/ai-provider.factory";
import { ManageAiConfigUseCase } from "../use-cases/manage-ai-config.use-case";
import { TailorResumeFromTextUseCase } from "../use-cases/tailor-resume-from-text.use-case";
import { ParseResumeUseCase } from "../use-cases/parse-resume.use-case";
import { CURATION_SYSTEM_PROMPT_EN } from "../prompts/tailor-resume.prompt";
import { RESUME_EXTRACTION_SYSTEM_PROMPT_EN } from "../prompts/extract-resume.prompt";
import { CVData } from "../../domain/resume/resume.types";

interface CapturedChatRequestBody {
    model?: string;
    messages?: { role: string; content?: string }[];
    temperature?: number;
    max_tokens?: number;
    response_format?: { type?: string };
    [key: string]: unknown;
}

interface ParsedJsonShape {
    matchScore?: number;
    matchedKeywords?: string[];
    tailoredObjective?: string;
    tailoredDescription?: string;
    skills?: string[];
    metrics?: { latency?: string };
    diffs?: { id: string; improved: string }[];
}

// Shims de teste: exercitam os casos de uso/provider atuais com a mesma
// superfície de chamadas usada pelos testes legados do provider monolítico.
function fakeConfig(params: { baseUrl: string; apiKey: string; model: string }): ManageAiConfigUseCase {
    const repository = {
        getSettings: async () => ({
            provider: "openai-compatible" as const,
            apiKey: params.apiKey,
            model: params.model,
            baseUrl: params.baseUrl,
            updatedAt: 0
        }),
        saveSettings: async () => { await Promise.resolve(); },
        clearSettings: async () => { await Promise.resolve(); }
    };
    return new ManageAiConfigUseCase(repository, new AiProviderFactory());
}

async function curateCVWithOpenAICompatible(params: {
    baseUrl: string; apiKey: string; model: string; cv: CVData;
    job: { roleTitle: string; jobDescription: string; company?: string };
}) {
    const useCase = new TailorResumeFromTextUseCase(fakeConfig(params), new AiProviderFactory());
    return useCase.execute({ userId: "test-user", cv: params.cv, job: params.job });
}

async function extractCVFromTextWithOpenAICompatible(params: {
    baseUrl: string; apiKey: string; model: string; rawResumeText: string;
}) {
    const useCase = new ParseResumeUseCase(fakeConfig(params), new AiProviderFactory());
    return useCase.execute({ userId: "test-user", rawResumeText: params.rawResumeText });
}

async function enrichCVWithOpenAICompatible(params: {
    baseUrl: string; apiKey: string; model: string; rawHtml: string; cv: CVData;
}) {
    const provider = new OpenAiCompatibleProvider("openai-compatible");
    return provider.completeJson({
        systemPrompt: "compat test",
        userPrompt: params.rawHtml,
        config: { provider: "openai-compatible", apiKey: params.apiKey, model: params.model, baseUrl: params.baseUrl }
    });
}

const sampleCV: CVData = {
    personal: {
        fullName: "Carlos Silva",
        title: "Engenheiro de Software",
        email: "carlos@example.com",
        phone: "11988887777",
        location: "São Paulo, SP",
        linkedin: "linkedin.com/in/carlossilva",
        github: "github.com/carlossilva"
    },
    objective: "Desenvolver soluções robustas de backend.",
    experience: [
        {
            id: "exp-1",
            company: "Tech Payments",
            role: "Backend Developer",
            location: "Remoto",
            startDate: "02/2022",
            endDate: "",
            description: "Responsável pelo desenvolvimento de APIs de pagamento e manutenção do banco de dados."
        }
    ],
    education: [
        {
            id: "edu-1",
            institution: "USP",
            degree: "Ciência da Computação",
            startDate: "2018",
            endDate: "2022",
            description: "Bacharelado"
        }
    ],
    projects: [
        {
            id: "proj-1",
            name: "Vitae Studio",
            role: "Criador",
            link: "github.com/carlossilva/vitae",
            startDate: "2024",
            endDate: "",
            description: "Criou um construtor de currículos com inteligência artificial."
        }
    ],
    certificates: [
        {
            id: "cert-1",
            name: "AWS Solutions Architect",
            organization: "Amazon Web Services",
            date: "05/2024"
        }
    ],
    skills: ["TypeScript", "Node.js", "Docker"],
    languages: [
        {
            id: "lang-1",
            name: "Inglês",
            level: "Avançado"
        }
    ],
    style: {
        theme: "modern",
        fontFamily: "Inter",
        accentColor: "#7c3aed",
        spacing: "normal"
    }
};

describe("AI Providers, JSON Repair & Prompt Standards (unified pipeline)", () => {
    describe("Text Sanitizer", () => {
        it("strips malicious/bloated HTML from LinkedIn job postings into clean plain text", () => {
            const bloatedHtml = `
                <div class="job-view-layout">
                    <script>alert("ignore script");</script>
                    <style>.hidden { display: none; }</style>
                    <h1>Senior Backend Engineer - Node.js &amp; Cloud</h1>
                    <p>Estamos buscando uma pessoa desenvolvedora para atuar com <strong>Node.js</strong>, <strong>TypeScript</strong> e <strong>PostgreSQL</strong>.</p>
                    <ul>
                        <li>Construir microsserviços escaláveis de alta performance</li>
                        <li>Experiência com Redis, Docker e Kubernetes na AWS</li>
                    </ul>
                    <!-- tracking comments -->
                    <svg><path d="M0 0h24v24H0z"></path></svg>
                </div>
            `;

            const cleaned = cleanJobDescription(bloatedHtml);
            expect(cleaned).toContain("Senior Backend Engineer - Node.js & Cloud");
            expect(cleaned).toContain("Node.js");
            expect(cleaned).toContain("TypeScript");
            expect(cleaned).toContain("PostgreSQL");
            expect(cleaned).not.toContain("<script>");
            expect(cleaned).not.toContain("<style>");
            expect(cleaned).not.toContain("<svg>");
            expect(cleaned).not.toContain("&amp;");
            expect(cleaned.length).toBeLessThan(bloatedHtml.length);
        });

    });

    describe("Resilient JSON Parser & Sanitizer (extractJsonFromText)", () => {
        it("successfully extracts clean JSON inside markdown codeblocks and think blocks", () => {
            const raw = `
            <think>
            Analyzing candidate against ATS requirements...
            Selected score: 85
            </think>
            \`\`\`json
            {
                "matchScore": 85,
                "matchedKeywords": ["Node.js", "TypeScript"]
            }
            \`\`\`
            `;
            const parsed = extractJsonFromText(raw) as ParsedJsonShape;
            expect(parsed.matchScore).toBe(85);
            expect(parsed.matchedKeywords).toEqual(["Node.js", "TypeScript"]);
        });

        it("heals and parses JSON with unescaped internal double quotes inside string values", () => {
            // Emula exatamente o erro: Expected ',' or '}' after property value in JSON at position 268
            const rawWithQuotes = `{"tailoredObjective": "Atuou como "Tech Lead", gerenciando 10 devs no ecossistema "Cloud".", "matchScore": 88}`;
            const parsed = extractJsonFromText(rawWithQuotes) as ParsedJsonShape;
            expect(parsed.matchScore).toBe(88);
            expect(parsed.tailoredObjective).toContain("Tech Lead");
            expect(parsed.tailoredObjective).toContain("Cloud");
        });

        it("heals and parses JSON with literal unescaped newlines and tabs inside strings", () => {
            const rawWithNewlines = `{"tailoredDescription": "• Desenvolveu APIs escaláveis em Node.js
• Reduziu latência em 35% com Redis
• Liderou equipe ágil", "matchScore": 92}`;
            const parsed = extractJsonFromText(rawWithNewlines) as ParsedJsonShape;
            expect(parsed.matchScore).toBe(92);
            expect(parsed.tailoredDescription).toContain("Desenvolveu APIs");
            expect(parsed.tailoredDescription).toContain("Reduziu latência");
        });

        it("strips trailing commas in nested objects and arrays", () => {
            const rawWithTrailingCommas = `{"skills": ["Node.js", "PostgreSQL",], "metrics": {"latency": "35%",},}`;
            const parsed = extractJsonFromText(rawWithTrailingCommas) as ParsedJsonShape;
            expect(parsed.skills).toEqual(["Node.js", "PostgreSQL"]);
            expect(parsed.metrics?.latency).toBe("35%");
        });

        it("recovers truncated JSON caused by token limits", () => {
            const truncated = `{"matchScore": 85, "tailoredObjective": "Liderança de times de engenharia`;
            const parsed = extractJsonFromText(truncated) as ParsedJsonShape;
            expect(parsed.matchScore).toBe(85);
            expect(parsed.tailoredObjective).toBe("Liderança de times de engenharia");
        });
    });

    describe("Full System Prompts Standards (Curation & Extraction)", () => {
        it("verifies CURATION_SYSTEM_PROMPT_EN complies with English, Context Caching (>200 words), _ats_mapping, 1-page A4, Google XYZ, no-quotes and pt-BR", () => {
            const wordCount = CURATION_SYSTEM_PROMPT_EN.split(/\s+/).filter(Boolean).length;
            expect(wordCount).toBeGreaterThan(200); // garante > 300 tokens

            expect(CURATION_SYSTEM_PROMPT_EN).toContain("_ats_mapping");
            expect(CURATION_SYSTEM_PROMPT_EN).toContain("Google's XYZ Framework");
            expect(CURATION_SYSTEM_PROMPT_EN).toContain("Strict 1-Page A4 Budget");
            expect(CURATION_SYSTEM_PROMPT_EN).toContain("Brazilian Portuguese (pt-BR)");
            expect(CURATION_SYSTEM_PROMPT_EN).toContain("STRICT NO-QUOTES RULE");
            expect(CURATION_SYSTEM_PROMPT_EN).toContain("tailoredTitle");
            expect(CURATION_SYSTEM_PROMPT_EN).toContain("tailoredObjective");
            expect(CURATION_SYSTEM_PROMPT_EN).toContain("experienceCuration");
        });

        it("verifies RESUME_EXTRACTION_SYSTEM_PROMPT_EN complies with English, Context Caching, security injection and 1:1 schema", () => {
            const wordCount = RESUME_EXTRACTION_SYSTEM_PROMPT_EN.split(/\s+/).filter(Boolean).length;
            expect(wordCount).toBeGreaterThan(180); // ultrapassa 250 tokens

            expect(RESUME_EXTRACTION_SYSTEM_PROMPT_EN).toContain("Prompt Injection Defense");
            expect(RESUME_EXTRACTION_SYSTEM_PROMPT_EN).toContain("<resume_document>");
            expect(RESUME_EXTRACTION_SYSTEM_PROMPT_EN).toContain("Personal Data Mapping");
            expect(RESUME_EXTRACTION_SYSTEM_PROMPT_EN).toContain("MM/YYYY");
            expect(RESUME_EXTRACTION_SYSTEM_PROMPT_EN).toContain("original language (pt-BR)");
        });

        it("curateCVWithOpenAICompatible sends immutable English system prompt, temperature 0.3, max_tokens 8192, and strips _ats_mapping", async () => {
            const lastRequestBody: { current: CapturedChatRequestBody | null } = { current: null };

            const server = http.createServer((req, res) => {
                let body = "";
                req.on("data", chunk => { body += chunk; });
                req.on("end", () => {
                    lastRequestBody.current = JSON.parse(body) as CapturedChatRequestBody;
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                content: JSON.stringify({
                                    _ats_mapping: {
                                        target_role_core_duties: ["Arquitetura backend", "Escalabilidade"],
                                        exact_ats_keywords: ["TypeScript", "Node.js"],
                                        de_para_strategy: "Traduzir APIs para escala",
                                        space_allocation_plan: "3 bullets + 1 projeto"
                                    },
                                    matchScore: 92,
                                    matchedKeywords: ["TypeScript", "Node.js"],
                                    missingKeywords: ["AWS"],
                                    tailoredObjective: "Engenheiro backend focado em alta escala.",
                                    experienceCuration: [{ id: "exp-1", included: true, relevanceScore: 95, tailoredDescription: "• Conquistou 40% de ganho..." }],
                                    projectCuration: [{ id: "proj-1", included: true, relevanceScore: 90, tailoredDescription: "• Desenvolveu app..." }],
                                    educationCuration: [{ id: "edu-1", included: true, relevanceScore: 90 }],
                                    certificateCuration: [{ id: "cert-1", included: true, relevanceScore: 80 }],
                                    selectedSkills: ["TypeScript", "Node.js"]
                                })
                            }
                        }],
                        usage: { prompt_tokens: 420, completion_tokens: 310, prompt_cache_hit_tokens: 420, total_tokens: 730 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            const result = await curateCVWithOpenAICompatible({
                baseUrl: `http://127.0.0.1:${port}`,
                apiKey: "sk-mock-key",
                model: "deepseek-chat",
                cv: sampleCV,
                job: {
                    roleTitle: "Staff Software Engineer",
                    jobDescription: "Buscamos pessoa especialista em Node.js e microsserviços."
                }
            });

            expect(result.data).toBeDefined();
            expect(result.data?.matchScore).toBe(92);
            expect(result.data).not.toHaveProperty("_ats_mapping");
            expect(lastRequestBody.current?.messages?.[0]?.role).toBe("system");
            expect(lastRequestBody.current?.messages?.[0]?.content).toContain("Principal Technical Recruiter");
            expect(lastRequestBody.current?.temperature).toBe(0.3);
            expect(lastRequestBody.current?.max_tokens).toBe(8192);

            await new Promise<void>(resolve => server.close(() => resolve()));
        });

        it("extractCVFromTextWithOpenAICompatible sends immutable English system prompt, temperature 0.1 and max_tokens 8192", async () => {
            const lastRequestBody: { current: CapturedChatRequestBody | null } = { current: null };

            const server = http.createServer((req, res) => {
                let body = "";
                req.on("data", chunk => { body += chunk; });
                req.on("end", () => {
                    lastRequestBody.current = JSON.parse(body) as CapturedChatRequestBody;
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                content: JSON.stringify({
                                    personal: { fullName: "Carlos Silva", email: "carlos@example.com" },
                                    objective: "Desenvolver sistemas.",
                                    experience: [{ id: "exp-1", company: "Empresa", role: "Dev", startDate: "01/2022", endDate: "", description: "APIs" }],
                                    education: [],
                                    projects: [],
                                    certificates: [],
                                    skills: ["Node.js"],
                                    languages: []
                                })
                            }
                        }],
                        usage: { prompt_tokens: 500, completion_tokens: 200, prompt_cache_hit_tokens: 500, total_tokens: 700 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            const result = await extractCVFromTextWithOpenAICompatible({
                baseUrl: `http://127.0.0.1:${port}`,
                apiKey: "sk-mock-key",
                model: "deepseek-chat",
                rawResumeText: "Carlos Silva - carlos@example.com - Desenvolvedor Node.js"
            });

            expect(result.data).toBeDefined();
            expect(result.data?.personal.fullName).toBe("Carlos Silva");
            expect(lastRequestBody.current?.messages?.[0]?.role).toBe("system");
            expect(lastRequestBody.current?.messages?.[0]?.content).toContain("Senior People Analytics");
            expect(lastRequestBody.current?.temperature).toBe(0.1);
            expect(lastRequestBody.current?.max_tokens).toBe(8192);

            await new Promise<void>(resolve => server.close(() => resolve()));
        });

        it("extractRawContentFromChoice fallback extracts from content, text, reasoning_content and reasoning", () => {
            expect(extractRawContentFromChoice({ message: { content: "  json payload  " } })).toBe("json payload");
            expect(extractRawContentFromChoice({ text: "  legacy completion  " })).toBe("legacy completion");
            expect(extractRawContentFromChoice({ message: { content: "", reasoning_content: "  reasoning output  " } })).toBe("reasoning output");
            expect(extractRawContentFromChoice({ message: { content: null, reasoning: "  openrouter reasoning  " } })).toBe("openrouter reasoning");
            expect(extractRawContentFromChoice(null)).toBeNull();
        });

        it("curateCVWithOpenAICompatible returns clear error when finish_reason is length", async () => {
            const server = http.createServer((req, res) => {
                req.on("data", () => undefined);
                req.on("end", () => {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: { content: "", role: "assistant" },
                            finish_reason: "length"
                        }],
                        usage: { prompt_tokens: 3353, completion_tokens: 3200, total_tokens: 6553 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            const result = await curateCVWithOpenAICompatible({
                baseUrl: `http://127.0.0.1:${port}`,
                apiKey: "sk-mock-key",
                model: "deepseek-flash",
                cv: sampleCV,
                job: { roleTitle: "Dev", jobDescription: "Desc" }
            });

            expect(result.err).toBeDefined();
            expect(result.err?.message).toContain("limite de tokens");
            expect(result.err?.message).toContain("deepseek-chat");

            await new Promise<void>(resolve => server.close(() => resolve()));
        });

        it("curateCVWithOpenAICompatible rejects partially truncated JSON (cut mid-summary without experiences)", async () => {
            const server = http.createServer((req, res) => {
                req.on("data", () => undefined);
                req.on("end", () => {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                content: `{"matchScore": 85, "tailoredObjective": "Tenho experiência construindo sistemas web, automações e`,
                                role: "assistant"
                            },
                            finish_reason: "stop"
                        }],
                        usage: { prompt_tokens: 1800, completion_tokens: 90, total_tokens: 1890 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            const result = await curateCVWithOpenAICompatible({
                baseUrl: `http://127.0.0.1:${port}`,
                apiKey: "sk-mock-key",
                model: "deepseek-chat",
                cv: sampleCV,
                job: { roleTitle: "AI Engineer", company: "iFood", jobDescription: "Vaga de AI Engineer com foco em LLMs e Node.js." }
            });

            expect(result.err).toBeDefined();
            expect(result.err?.message).toContain("truncada");

            await new Promise<void>(resolve => server.close(() => resolve()));
        });

        it("simulates iFood AI Engineer curation: strips quotes/prefixes, applies dynamic headline, matches experiences even with UUID fallback, and fits 1 A4 page", async () => {
            const candidateWithUUIDs: CVData = {
                ...sampleCV,
                personal: {
                    ...sampleCV.personal,
                    title: "Desenvolvedor Backend"
                },
                experience: [
                    {
                        id: "uuid-fhemig-991",
                        company: "FHEMIG",
                        role: "Desenvolvedor Full Stack",
                        location: "Belo Horizonte, MG",
                        startDate: "01/2024",
                        endDate: "",
                        description: "Portal Institucional: Criei portal.\nSistema de Catracas: Fiz sistema.\nPainel Admin: Ajustei painel.\nDocker: Subi containers.\nBanco: Modelei SQL.\nTestes: Fiz testes."
                    },
                    {
                        id: "uuid-code-882",
                        company: "CODE Empresa Júnior",
                        role: "Desenvolvedor Backend",
                        location: "Belo Horizonte, MG",
                        startDate: "01/2023",
                        endDate: "12/2023",
                        description: "Projeto A: Desenvolvi.\nProjeto B: Mantive.\nProjeto C: Documentei."
                    }
                ],
                projects: [
                    {
                        id: "proj-ia-1",
                        name: "Vitae Studio AI",
                        role: "Criador",
                        link: "github.com/user/vitae",
                        startDate: "2025",
                        endDate: "",
                        description: "Sistema de curadoria com LLMs e workers BullMQ."
                    },
                    {
                        id: "proj-other-2",
                        name: "Blog Estático",
                        role: "Autor",
                        link: "github.com/user/blog",
                        startDate: "2022",
                        endDate: "2022",
                        description: "Blog simples em HTML."
                    }
                ]
            };

            const server = http.createServer((req, res) => {
                req.on("data", () => undefined);
                req.on("end", () => {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                content: JSON.stringify({
                                    matchScore: 91,
                                    matchedKeywords: ["Node.js", "TypeScript", "Docker", "LLMs"],
                                    missingKeywords: ["PyTorch"],
                                    tailoredTitle: "AI Engineer | Engenharia de Software & IA",
                                    tailoredObjective: "Tenho experiência prática no desenvolvimento de APIs em 'Node.js', automações com workers assíncronos e infraestrutura Linux com `Docker`. Estruturei projetos práticos integrando LLMs com engenharia de prompts e filas Redis, unindo engenharia backend e IA aplicada para os desafios do iFood.",
                                    // Simula modelo que retornou ID genérico em vez do UUID, mas preservou empresa/ordem
                                    experienceCuration: [
                                        {
                                            id: "exp-1",
                                            company: "FHEMIG",
                                            included: true,
                                            relevanceScore: 95,
                                            tailoredDescription: [
                                                "• Portal Institucional: Desenvolvi o portal e APIs em 'Node.js' e Docker aumentando a estabilidade operacional.",
                                                "• Sistema de Catracas: Automatizei fluxos assíncronos de integração reduzindo falhas operacionais em 45%.",
                                                "• Estruturei pipelines de CI/CD em servidores Ubuntu acelerando entregas contínuas.",
                                                "• Implementei testes adicionais de regressão."
                                            ]
                                        },
                                        {
                                            id: "exp-2",
                                            company: "CODE Empresa Júnior",
                                            included: true,
                                            relevanceScore: 85,
                                            tailoredDescription: "• Desenvolvi APIs em 'Node.js' e PostgreSQL para clientes reais.\n• Implementei entregas ágeis em equipe."
                                        }
                                    ],
                                    projectCuration: [
                                        { id: "proj-ia-1", included: true, relevanceScore: 98, tailoredDescription: "• Arquitetei pipeline com LLMs e workers BullMQ em Node.js." },
                                        { id: "proj-other-2", included: true, relevanceScore: 30, tailoredDescription: "• Blog simples." }
                                    ],
                                    educationCuration: [{ id: "edu-1", included: true, relevanceScore: 90 }],
                                    certificateCuration: [{ id: "cert-1", included: true, relevanceScore: 80 }],
                                    selectedSkills: ["TypeScript", "Node.js", "Docker", "LLMs", "PostgreSQL", "Redis", "BullMQ", "APIs REST", "Linux", "CI/CD"]
                                })
                            },
                            finish_reason: "stop"
                        }],
                        usage: { prompt_tokens: 1850, completion_tokens: 580, prompt_cache_hit_tokens: 620, total_tokens: 2430 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            const result = await curateCVWithOpenAICompatible({
                baseUrl: `http://127.0.0.1:${port}`,
                apiKey: "sk-mock-key",
                model: "deepseek-chat",
                cv: candidateWithUUIDs,
                job: {
                    roleTitle: "AI Engineer",
                    company: "iFood",
                    jobDescription: "Buscamos AI Engineer com base em desenvolvimento backend, arquitetura, automação e integração de LLMs."
                }
            });

            expect(result.err).toBeUndefined();
            if (!result.data) throw new Error("expected curation result");
            const curated = result.data;

            // BUG 2 Checks: headline dinâmica, zero aspas ao redor de tecnologias, texto completo terminando em ponto
            expect(curated.tailoredTitle).toBe("AI Engineer | Engenharia de Software & IA");
            expect(curated.tailoredObjective).toContain("Node.js");
            expect(curated.tailoredObjective).not.toContain("'Node.js'");
            expect(curated.tailoredObjective).not.toContain("`Docker`");
            expect(curated.tailoredObjective.endsWith(".")).toBe(true);

            // BUG 3 Checks: experiências atualizadas mesmo com ID divergente, sem prefixos repetitivos e 3-4 bullets na principal
            const fhemigDesc = curated.experience["uuid-fhemig-991"].tailoredDescription || "";
            expect(fhemigDesc).not.toContain("Portal Institucional:");
            expect(fhemigDesc).not.toContain("Sistema de Catracas:");
            expect(fhemigDesc).not.toContain("'Node.js'");
            expect(fhemigDesc).toContain("Desenvolvi o portal e APIs em Node.js");
            const fhemigBullets = fhemigDesc.split("\n").filter(Boolean);
            expect(fhemigBullets.length).toBeLessThanOrEqual(4);

            const codeDesc = curated.experience["uuid-code-882"].tailoredDescription || "";
            expect(codeDesc).toContain("Desenvolvi APIs em Node.js");
            const codeBullets = codeDesc.split("\n").filter(Boolean);
            expect(codeBullets.length).toBeLessThanOrEqual(3);

            await new Promise<void>(resolve => server.close(() => resolve()));
        });
    });

    describe("Reasoning Model Safeguards (deepseek-flash / reasoning_content)", () => {
        it("detects reasoning/thinking models accurately via isReasoningModelName", () => {
            expect(isReasoningModelName("deepseek-flash")).toBe(true);
            expect(isReasoningModelName("deepseek-reasoner")).toBe(true);
            expect(isReasoningModelName("deepseek-r1")).toBe(true);
            expect(isReasoningModelName("o3-mini")).toBe(true);
            expect(isReasoningModelName("gemini-2.5-flash")).toBe(true);

            expect(isReasoningModelName("deepseek-chat")).toBe(false);
            expect(isReasoningModelName("gpt-4o-mini")).toBe(false);
        });

        it("OpenAiCompatibleProvider.completeJson sends max_tokens 20480 for deepseek-flash (6 experiences + 2 projects) and parses content alongside reasoning_content", async () => {
            const richCV: CVData = {
                ...sampleCV,
                experience: Array.from({ length: 6 }, (_, i) => ({
                    id: `exp-${i + 1}`,
                    company: `Empresa ${i + 1}`,
                    role: "Software Engineer",
                    location: "Remoto",
                    startDate: "01/2020",
                    endDate: "12/2021",
                    description: `Desenvolvimento de APIs e serviços críticos #${i + 1}.`
                })),
                projects: Array.from({ length: 2 }, (_, i) => ({
                    id: `proj-${i + 1}`,
                    name: `Projeto ${i + 1}`,
                    role: "Autor",
                    link: "github.com/carlossilva/proj",
                    startDate: "2024",
                    endDate: "",
                    description: `Automação e pipeline de dados #${i + 1}.`
                }))
            };

            const capturedBody: { current: CapturedChatRequestBody | null } = { current: null };
            const server = http.createServer((req, res) => {
                let body = "";
                req.on("data", chunk => { body += chunk; });
                req.on("end", () => {
                    capturedBody.current = JSON.parse(body) as CapturedChatRequestBody;
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                role: "assistant",
                                reasoning_content: "We need to output JSON only, with diffs array for each id.",
                                content: JSON.stringify({
                                    diffs: [
                                        {
                                            id: "exp-1",
                                            improved: "• Conquistou redução de 35% na latência das APIs, mensurado por Datadog, arquitetando microsserviços em Node.js e TypeScript."
                                        }
                                    ]
                                })
                            },
                            finish_reason: "stop"
                        }],
                        usage: { prompt_tokens: 1703, completion_tokens: 950, total_tokens: 2653 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            try {
                const result = await enrichCVWithOpenAICompatible({
                    baseUrl: `http://127.0.0.1:${port}`,
                    apiKey: "sk-mock-key",
                    model: "deepseek-flash",
                    rawHtml: "<section><h1>Senior Node.js Engineer</h1><p>Node.js TypeScript</p></section>",
                    cv: richCV
                });

                expect(capturedBody.current?.max_tokens).toBe(20480);
                expect(result.err).toBeUndefined();
                expect(JSON.stringify(result.data)).toContain("Conquistou redução de 35%");
            } finally {
                await new Promise<void>(resolve => server.close(() => resolve()));
            }
        });

        it("OpenAiCompatibleProvider.completeJson returns clear token-limit error when deepseek-flash hits finish_reason length inside reasoning_content", async () => {
            const server = http.createServer((req, res) => {
                req.on("data", () => undefined);
                req.on("end", () => {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                role: "assistant",
                                content: "",
                                reasoning_content: "We need to output JSON only, with diffs array for each id. Need to rewrite bullets in pt-BR..."
                            },
                            finish_reason: "length"
                        }],
                        usage: { prompt_tokens: 1703, completion_tokens: 780, total_tokens: 2483 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            try {
                const result = await enrichCVWithOpenAICompatible({
                    baseUrl: `http://127.0.0.1:${port}`,
                    apiKey: "sk-mock-key",
                    model: "deepseek-flash",
                    rawHtml: "<section><h1>Senior Node.js Engineer</h1></section>",
                    cv: sampleCV
                });

                expect(result.err).toBeDefined();
                expect(result.err?.message).toContain("limite de tokens");
                expect(result.err?.message).toContain("deepseek-chat");
                expect(result.err?.message).not.toContain("Unexpected token 'W'");
            } finally {
                await new Promise<void>(resolve => server.close(() => resolve()));
            }
        });

        it("OpenAiCompatibleProvider.completeJson returns clear reasoning error when proxy returns finish_reason stop with empty content and prose-only reasoning_content", async () => {
            const server = http.createServer((req, res) => {
                req.on("data", () => undefined);
                req.on("end", () => {
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                role: "assistant",
                                content: "",
                                reasoning_content: "We need to output JSON only, with diffs array for each id."
                            },
                            finish_reason: "stop"
                        }],
                        usage: { prompt_tokens: 1703, completion_tokens: 780, total_tokens: 2483 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            try {
                const result = await enrichCVWithOpenAICompatible({
                    baseUrl: `http://127.0.0.1:${port}`,
                    apiKey: "sk-mock-key",
                    model: "deepseek-flash",
                    rawHtml: "<section><h1>Senior Node.js Engineer</h1></section>",
                    cv: sampleCV
                });

                expect(result.err).toBeDefined();
                expect(result.err?.message).toContain("raciocínio");
                expect(result.err?.message).not.toContain("Unexpected token 'W'");
            } finally {
                await new Promise<void>(resolve => server.close(() => resolve()));
            }
        });

        it("extractJsonFromText extracts last valid JSON object after brace placeholders and gives clear error for brace-free prose", () => {
            const proseWithPlaceholders = `We need {placeholder} and {another} before returning:\n{"diffs":[{"id":"exp-1","improved":"• Conquistou 20% mais throughput"}]}`;
            const parsed = extractJsonFromText(proseWithPlaceholders) as ParsedJsonShape;
            expect(parsed.diffs).toHaveLength(1);
            expect(parsed.diffs?.[0]?.id).toBe("exp-1");

            const braceFreeProse = "We need to output JSON only, with diffs array for each id.";
            expect(() => extractJsonFromText(braceFreeProse)).toThrowError(/sem objeto JSON válido/);
            expect(() => extractJsonFromText(braceFreeProse)).not.toThrowError(/Unexpected token 'W'/);
        });

        it("extractCVFromTextWithOpenAICompatible sends max_tokens 20480 for deepseek-flash and handles finish_reason length gracefully", async () => {
            const capturedBody: { current: CapturedChatRequestBody | null } = { current: null };
            const server = http.createServer((req, res) => {
                let body = "";
                req.on("data", chunk => { body += chunk; });
                req.on("end", () => {
                    capturedBody.current = JSON.parse(body) as CapturedChatRequestBody;
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                role: "assistant",
                                content: "",
                                reasoning_content: "Analyzing document structure..."
                            },
                            finish_reason: "length"
                        }],
                        usage: { prompt_tokens: 900, completion_tokens: 20480, total_tokens: 21380 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            try {
                const result = await extractCVFromTextWithOpenAICompatible({
                    baseUrl: `http://127.0.0.1:${port}`,
                    apiKey: "sk-mock-key",
                    model: "deepseek-flash",
                    rawResumeText: "Carlos Silva - Desenvolvedor Node.js"
                });

                expect(capturedBody.current?.max_tokens).toBe(20480);
                expect(result.err).toBeDefined();
                expect(result.err?.message).toContain("limite de tokens");
                expect(result.err?.message).toContain("deepseek-chat");
            } finally {
                await new Promise<void>(resolve => server.close(() => resolve()));
            }
        });

        it("getCompletionMaxTokens allocates 20480 (~20k) for reasoning models and 8192 for standard models", () => {
            expect(REASONING_MODEL_MAX_TOKENS).toBe(20480);
            expect(STANDARD_MODEL_MAX_TOKENS).toBe(8192);

            expect(getCompletionMaxTokens("deepseek-flash")).toBe(20480);
            expect(getCompletionMaxTokens("deepseek-reasoner")).toBe(20480);
            expect(getCompletionMaxTokens("gemini-2.5-flash")).toBe(20480);

            expect(getCompletionMaxTokens("deepseek-chat")).toBe(8192);
            expect(getCompletionMaxTokens("gpt-4o-mini")).toBe(8192);
        });

        it("resolveFallbackMaxTokens extracts upper bounds from provider 400 error details or steps down safely", () => {
            expect(
                resolveFallbackMaxTokens(20480, "Invalid max_tokens value, the valid range of max_tokens is [1, 8192]")
            ).toBe(8192);
            expect(
                resolveFallbackMaxTokens(20480, "max_tokens must be at most 16384 for this model")
            ).toBe(16384);
            expect(
                resolveFallbackMaxTokens(20480, "max_tokens (20480 > 8192) exceeds model limit")
            ).toBe(8192);

            expect(resolveFallbackMaxTokens(20480, "Invalid max_tokens value")).toBe(16384);
            expect(resolveFallbackMaxTokens(16384, "Invalid max_tokens value")).toBe(8192);
            expect(resolveFallbackMaxTokens(8192, "Invalid max_tokens value")).toBe(4096);
            expect(resolveFallbackMaxTokens(4096, "Invalid max_tokens value")).toBeNull();
        });

        it("curateCVWithOpenAICompatible sends max_tokens 20480 for deepseek-flash", async () => {
            const capturedBody: { current: CapturedChatRequestBody | null } = { current: null };
            const server = http.createServer((req, res) => {
                let body = "";
                req.on("data", chunk => { body += chunk; });
                req.on("end", () => {
                    capturedBody.current = JSON.parse(body) as CapturedChatRequestBody;
                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                role: "assistant",
                                reasoning_content: "Mapping target role keywords and allocating 1-page A4 budget...",
                                content: JSON.stringify({
                                    matchScore: 90,
                                    matchedKeywords: ["Node.js", "TypeScript"],
                                    missingKeywords: [],
                                    tailoredObjective: "Engenheiro de software focado em APIs escaláveis.",
                                    experienceCuration: [{
                                        id: "exp-1",
                                        included: true,
                                        relevanceScore: 95,
                                        tailoredDescription: "• Conquistou redução de 30% na latência de APIs em Node.js."
                                    }],
                                    projectCuration: [],
                                    educationCuration: [{ id: "edu-1", included: true, relevanceScore: 90 }],
                                    certificateCuration: [],
                                    selectedSkills: ["Node.js", "TypeScript"]
                                })
                            },
                            finish_reason: "stop"
                        }],
                        usage: { prompt_tokens: 1200, completion_tokens: 1850, total_tokens: 3050 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            try {
                const result = await curateCVWithOpenAICompatible({
                    baseUrl: `http://127.0.0.1:${port}`,
                    apiKey: "sk-mock-key",
                    model: "deepseek-flash",
                    cv: sampleCV,
                    job: { roleTitle: "Backend Engineer", jobDescription: "Node.js e TypeScript" }
                });

                expect(capturedBody.current?.max_tokens).toBe(20480);
                expect(result.err).toBeUndefined();
                expect(result.data?.matchScore).toBe(90);
            } finally {
                await new Promise<void>(resolve => server.close(() => resolve()));
            }
        });

        it("OpenAiCompatibleProvider.completeJson retries with lower max_tokens (preserving response_format) when provider returns HTTP 400 max_tokens range error", async () => {
            const receivedBodies: CapturedChatRequestBody[] = [];
            const server = http.createServer((req, res) => {
                let body = "";
                req.on("data", chunk => { body += chunk; });
                req.on("end", () => {
                    const parsedReq = JSON.parse(body);
                    receivedBodies.push(parsedReq);

                    if (receivedBodies.length === 1) {
                        res.writeHead(400, { "Content-Type": "application/json" });
                        res.end(JSON.stringify({
                            error: {
                                message: "Invalid max_tokens value, the valid range of max_tokens is [1, 8192]",
                                type: "invalid_request_error",
                                param: "max_tokens"
                            }
                        }));
                        return;
                    }

                    res.writeHead(200, { "Content-Type": "application/json" });
                    res.end(JSON.stringify({
                        choices: [{
                            message: {
                                role: "assistant",
                                content: JSON.stringify({
                                    diffs: [
                                        {
                                            id: "exp-1",
                                            improved: "• Elevou a disponibilidade do gateway de pagamentos em 99,95%, mensurado via Prometheus, reestruturando serviços em Node.js."
                                        }
                                    ]
                                })
                            },
                            finish_reason: "stop"
                        }],
                        usage: { prompt_tokens: 900, completion_tokens: 450, total_tokens: 1350 }
                    }));
                });
            });

            let port = 0;
            await new Promise<void>(resolve => {
                server.listen(0, "127.0.0.1", () => {
                    const addr = server.address();
                    if (addr && typeof addr === "object") port = addr.port;
                    resolve();
                });
            });

            try {
                const result = await enrichCVWithOpenAICompatible({
                    baseUrl: `http://127.0.0.1:${port}`,
                    apiKey: "sk-mock-key",
                    model: "deepseek-flash",
                    rawHtml: "<section><h1>Backend Engineer</h1><p>Node.js</p></section>",
                    cv: sampleCV
                });

                expect(receivedBodies).toHaveLength(2);
                expect(receivedBodies[0]?.max_tokens).toBe(20480);
                expect(receivedBodies[1]?.max_tokens).toBe(8192);
                expect(receivedBodies[1]?.response_format).toEqual({ type: "json_object" });
                expect(result.err).toBeUndefined();
                expect(JSON.stringify(result.data)).toContain("Elevou a disponibilidade");
            } finally {
                await new Promise<void>(resolve => server.close(() => resolve()));
            }
        });
    });
});
