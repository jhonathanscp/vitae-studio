import type { Result } from "../../shared/result";
import type { AiProviderError } from "../errors/ai-provider.error";
import type { AIProviderType, ResolvedAiProviderConfig } from "../ai/ai-provider.types";

export interface AiJsonRequest {
    systemPrompt: string;
    userPrompt: string;
    config: ResolvedAiProviderConfig;
    /**
     * Tipo de saída estruturada esperada. Cada provedor mapeia internamente:
     * Gemini usa responseSchema nativo; OpenAI-compat usa `json_object`.
     */
    schemaKind?: "curation" | "extracted-cv";
    temperature?: number;
}

export interface AiConnectionTestResult {
    ok: boolean;
    message: string;
}

/**
 * Strategy de provedor de IA. Cada implementação cuida apenas do
 * transporte do seu gateway; montagem de prompt e normalização da
 * resposta vivem na camada `application`.
 */
export interface IAiProviderFactory {
    getProvider(provider: AIProviderType): IAiProvider;
}

export interface IAiProvider {
    readonly provider: AIProviderType;
    completeJson(request: AiJsonRequest): Promise<Result<AiProviderError, unknown>>;
    testConnection(config: ResolvedAiProviderConfig): Promise<AiConnectionTestResult>;
    listModels(config: ResolvedAiProviderConfig): Promise<Result<AiProviderError, string[]>>;
}
