import { GoogleGenAI } from "@google/genai";
import type {
    AiConnectionTestResult,
    AiJsonRequest,
    IAiProvider
} from "../../domain/ports/ai-provider.port";
import type { ResolvedAiProviderConfig } from "../../domain/ai/ai-provider.types";
import { ConfigurationError } from "../../domain/errors/configuration.error";
import type { Result } from "../../shared/result";
import { extractGeminiErrorMessage, mapGeminiError } from "./ai-errors";
import { extractJsonFromText } from "../../application/ai-response/json-repair";
import { AiInvalidResponseError, type AiProviderError } from "../../domain/errors/ai-provider.error";
import { CurationResponseSchema } from "./gemini-curation.schema";
import { CVResponseSchema } from "./gemini-cv.schema";

/** Adapter do Google GenAI. Não conhece prompts de negócio além do texto recebido. */
export class GeminiProvider implements IAiProvider {
    readonly provider = "gemini" as const;
    private cachedClient: GoogleGenAI | null = null;
    private cachedClientKey: string | null = null;

    private getClient(apiKey: string): GoogleGenAI {
        const resolvedKey = apiKey.trim();
        if (!resolvedKey) {
            throw new ConfigurationError("A API Key do Gemini não foi configurada. Configure um provedor de IA nas configurações da plataforma.");
        }
        if (this.cachedClient === null || this.cachedClientKey !== resolvedKey) {
            this.cachedClient = new GoogleGenAI({ apiKey: resolvedKey, httpOptions: { timeout: 45000 } });
            this.cachedClientKey = resolvedKey;
        }
        return this.cachedClient;
    }

    async completeJson(request: AiJsonRequest): Promise<Result<AiProviderError, unknown>> {
        try {
            const ai = this.getClient(request.config.apiKey);
            const response = await ai.models.generateContent({
                model: request.config.model.trim(),
                contents: `${request.systemPrompt}\n\n${request.userPrompt}`,
                config: {
                    responseMimeType: "application/json",
                    ...(request.schemaKind
                        ? { responseSchema: (request.schemaKind === "curation" ? CurationResponseSchema : CVResponseSchema) as never }
                        : {})
                }
            });
            if (!response.text) {
                return { err: new AiInvalidResponseError("Não foi possível obter resposta em texto do Gemini.") };
            }
            return { data: extractJsonFromText(response.text) };
        } catch (error) {
            return mapGeminiError(error);
        }
    }

    async testConnection(config: ResolvedAiProviderConfig): Promise<AiConnectionTestResult> {
        const model = config.model;
        try {
            const ai = new GoogleGenAI({ apiKey: config.apiKey, httpOptions: { timeout: 12000 } });
            await ai.models.generateContent({ model, contents: "Responda apenas: OK" });
            return { ok: true, message: `Conexão com Google Gemini (${model}) estabelecida com sucesso!` };
        } catch (error) {
            const rawMsg = String((error as Error)?.message || "");
            let cleanMsg = extractGeminiErrorMessage(error);
            if (rawMsg.includes("504") || rawMsg.includes("DEADLINE_EXCEEDED") || rawMsg.includes("aborted") || rawMsg.includes("timeout")) {
                cleanMsg = `O modelo "${model}" demorou mais de 12 segundos para responder na API do Google (timeout ou alta sobrecarga). Experimente um modelo mais ágil como gemini-3.5-flash-lite ou gemini-2.5-flash.`;
            } else if (rawMsg.includes("503") || rawMsg.includes("high demand")) {
                cleanMsg = `O modelo "${model}" está com alta demanda nos servidores da Google. Tente novamente em instantes ou utilize gemini-3.5-flash-lite.`;
            }
            return { ok: false, message: `Falha na conexão com Gemini: ${cleanMsg}` };
        }
    }

    async listModels(config: ResolvedAiProviderConfig): Promise<Result<AiProviderError, string[]>> {
        if (!config.apiKey.trim()) {
            return { err: new ConfigurationError("Informe uma API Key do Gemini para listar os modelos disponíveis.") };
        }
        try {
            return { data: await fetchGeminiModels(config.apiKey) };
        } catch (error) {
            return mapGeminiError(error);
        }
    }
}

async function fetchGeminiModels(apiKey: string): Promise<string[]> {
    const ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 15000 } });
    const models: string[] = [];
    try {
        const pager = await ai.models.list({ config: { pageSize: 100 } });
        for await (const model of pager) {
            const supportsText = model.supportedActions?.includes("generateContent") ?? true;
            const name = model.name?.replace(/^models\//, "");
            if (!name || !supportsText) continue;
            const lower = name.toLowerCase();
            const isExcluded =
                lower.includes("-tts") || lower.includes("-image") || lower.includes("-transcribe") ||
                lower.includes("robotics") || lower.includes("computer-use") || lower.includes("embedding");
            if (!isExcluded) models.push(name);
        }
    } catch (err) {
        throw new Error(`Falha ao listar modelos do Gemini: ${extractGeminiErrorMessage(err)}`, { cause: err });
    }
    return sortModelsNewestFirst(Array.from(new Set(models)));
}

function extractModelVersion(name: string): number {
    const match = name.match(/^gemini-(\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : -1;
}

export function sortModelsNewestFirst(models: string[]): string[] {
    return models.sort((a, b) => {
        const versionDiff = extractModelVersion(b) - extractModelVersion(a);
        if (versionDiff !== 0) return versionDiff;
        const previewDiff = Number(a.includes("preview")) - Number(b.includes("preview"));
        if (previewDiff !== 0) return previewDiff;
        return a.localeCompare(b);
    });
}
