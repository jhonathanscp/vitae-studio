import type {
    AiConnectionTestResult,
    AiJsonRequest,
    IAiProvider
} from "../../domain/ports/ai-provider.port";
import type { AIProviderType, ResolvedAiProviderConfig } from "../../domain/ai/ai-provider.types";
import { ConfigurationError } from "../../domain/errors/configuration.error";
import type { AiProviderError } from "../../domain/errors/ai-provider.error";
import type { Result } from "../../shared/result";
import { extractJsonFromText } from "../../application/ai-response/json-repair";
import { mapOpenAiError } from "./ai-errors";
import {
    fetchOpenAICompatibleModels,
    getCompletionMaxTokens,
    getCompletionTimeoutMs,
    postChatCompletionsWithFallback,
    resolveChoiceContent,
    testOpenAICompatibleConnection
} from "./openai-chat.client";

/**
 * Adapter para gateways compatíveis com OpenAI (OpenAI oficial e
 * OpenAPI/9router). Transporte e fallbacks ficam em `openai-chat.client`.
 */
export class OpenAiCompatibleProvider implements IAiProvider {
    constructor(readonly provider: Exclude<AIProviderType, "gemini">) {}

    async completeJson(request: AiJsonRequest): Promise<Result<AiProviderError, unknown>> {
        const { config } = request;
        if (!config.baseUrl.trim()) {
            return { err: new ConfigurationError("A Base URL do provedor compatível com OpenAI não foi configurada.") };
        }
        if (!config.model.trim()) {
            return { err: new ConfigurationError("O modelo de IA não foi configurado.") };
        }

        const maxTokens = getCompletionMaxTokens(config.model);
        const timeoutMs = getCompletionTimeoutMs(config.model);

        try {
            const response = await postChatCompletionsWithFallback(
                config.baseUrl,
                config.apiKey,
                {
                    model: config.model.trim(),
                    messages: [
                        { role: "system", content: request.systemPrompt },
                        { role: "user", content: request.userPrompt }
                    ],
                    temperature: request.temperature ?? 0.3,
                    max_tokens: maxTokens,
                    response_format: { type: "json_object" }
                },
                timeoutMs
            );

            const choice = response.data?.choices?.[0];
            const resolved = resolveChoiceContent({
                choice,
                usage: response.data?.usage,
                maxTokens,
                logTag: "[OpenAI-Compatible]",
                emptyErrorMessage: "O provedor de IA retornou uma resposta vazia ou em formato inesperado."
            });
            if (resolved.err) {
                return { err: resolved.err };
            }

            return { data: extractJsonFromText(resolved.data, { rejectTruncated: true }) };
        } catch (error) {
            return mapOpenAiError(error);
        }
    }

    async testConnection(config: ResolvedAiProviderConfig): Promise<AiConnectionTestResult> {
        return testOpenAICompatibleConnection({ apiKey: config.apiKey, model: config.model, baseUrl: config.baseUrl });
    }

    async listModels(config: ResolvedAiProviderConfig): Promise<Result<AiProviderError, string[]>> {
        try {
            const models = await fetchOpenAICompatibleModels({ apiKey: config.apiKey, baseUrl: config.baseUrl });
            return { data: models };
        } catch (error) {
            return mapOpenAiError(error);
        }
    }
}
