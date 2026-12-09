import axios, { isAxiosError } from "axios";
import { AiInvalidResponseError } from "../../domain/errors/ai-provider.error";
import { ConfigurationError } from "../../domain/errors/configuration.error";
import { logger } from "../../shared/logger";
import { extractAxiosErrorDetail } from "./ai-errors";

import { normalizeBaseUrl } from "../../domain/ai/provider-url";
export { normalizeBaseUrl };

function buildAuthHeaders(apiKey?: string): Record<string, string> {
    const headers: Record<string, string> = {
        "Content-Type": "application/json"
    };

    if (apiKey && apiKey.trim() !== "") {
        headers["Authorization"] = `Bearer ${apiKey.trim()}`;
    }

    return headers;
}

export function isReasoningModelName(model: string): boolean {
    return /(?:reason|r1|think|flash|qwq|(?:^|[/:_-])o[134](?:$|[/:_-])|gemini-2\.5|gemini-3)/i.test(model);
}

export const REASONING_MODEL_MAX_TOKENS = 20480;
export const STANDARD_MODEL_MAX_TOKENS = 8192;
const MAX_TOKENS_FALLBACK_TIERS = [16384, 8192, 4096] as const;
const REASONING_COMPLETION_TIMEOUT_MS = 240000;
const STANDARD_COMPLETION_TIMEOUT_MS = 120000;

export function getCompletionMaxTokens(model: string): number {
    return isReasoningModelName(model)
        ? REASONING_MODEL_MAX_TOKENS
        : STANDARD_MODEL_MAX_TOKENS;
}

export function getCompletionTimeoutMs(model: string): number {
    return isReasoningModelName(model)
        ? REASONING_COMPLETION_TIMEOUT_MS
        : STANDARD_COMPLETION_TIMEOUT_MS;
}

export function resolveFallbackMaxTokens(currentMaxTokens: number, errorDetail: string): number | null {
    const rangeMatch = errorDetail.match(
        /(?:\[\s*\d+\s*(?:,|\.\.)\s*|between\s+\d+\s+and\s+)(\d{3,6})/i
    );
    const limitMatch = errorDetail.match(
        /(?:at most|maximum(?:\s+allowed)?(?:\s+value)?(?:\s+of|\s+is)?|<=|cannot exceed|exceeds(?:\s+the)?(?:\s+maximum|\s+limit)?(?:\s+of)?|less than or equal to|greater than|\d+\s*\)?\s*>\s*)\s*(\d{3,6})/i
    );

    const rawParsed = rangeMatch?.[1] ?? limitMatch?.[1];
    if (rawParsed) {
        const parsedLimit = Number.parseInt(rawParsed, 10);
        if (Number.isFinite(parsedLimit) && parsedLimit >= 1024 && parsedLimit < currentMaxTokens) {
            return parsedLimit;
        }
    }

    const nextTier = MAX_TOKENS_FALLBACK_TIERS.find(tier => tier < currentMaxTokens);
    return nextTier ?? null;
}

function isMaxTokens400Error(err: unknown): { matched: boolean; detail: string } {
    if (!isAxiosError(err) || err.response?.status !== 400) {
        return { matched: false, detail: "" };
    }

    const detail = extractAxiosErrorDetail(err);
    const param = (err.response?.data as { error?: { param?: string } })?.error?.param;
    const matched =
        param === "max_tokens" ||
        param === "max_completion_tokens" ||
        /max_(?:tokens|output_tokens|completion_tokens)|completion tokens|in the completion/i.test(detail);

    return { matched, detail };
}

export interface TokenUsageLike {
    completion_tokens?: number;
    prompt_tokens?: number;
    prompt_cache_hit_tokens?: number;
    total_tokens?: number;
    [key: string]: unknown;
}

interface ChatChoiceLike {
    message?: {
        content?: unknown;
        reasoning_content?: unknown;
        reasoning?: unknown;
    };
    text?: unknown;
    finish_reason?: unknown;
}

function asChoice(choice: unknown): ChatChoiceLike | null {
    return choice && typeof choice === "object" ? (choice as ChatChoiceLike) : null;
}

export function extractRawContentFromChoice(choice: unknown): string | null {
    const c = asChoice(choice);
    if (!c) return null;

    if (typeof c.message?.content === "string" && c.message.content.trim()) {
        return c.message.content.trim();
    }
    if (typeof c.text === "string" && c.text.trim()) {
        return c.text.trim();
    }
    if (typeof c.message?.reasoning_content === "string" && c.message.reasoning_content.trim()) {
        return c.message.reasoning_content.trim();
    }
    if (typeof c.message?.reasoning === "string" && c.message.reasoning.trim()) {
        return c.message.reasoning.trim();
    }
    return null;
}

export function hasPrimaryChoiceContent(choice: unknown): boolean {
    const c = asChoice(choice);
    return (
        (typeof c?.message?.content === "string" && c.message.content.trim().length > 0) ||
        (typeof c?.text === "string" && c.text.trim().length > 0)
    );
}

export function resolveChoiceContent(params: {
    choice: unknown;
    usage: unknown;
    maxTokens: number;
    logTag: string;
    emptyErrorMessage: string;
}): { data: string; err?: undefined } | { err: AiInvalidResponseError; data?: undefined } {
    const { choice, usage, maxTokens, logTag, emptyErrorMessage } = params;
    const finishReason = asChoice(choice)?.finish_reason;
    const rawContent = extractRawContentFromChoice(choice);
    const primaryPresent = hasPrimaryChoiceContent(choice);
    const completionTokens = (usage as TokenUsageLike | null)?.completion_tokens;

    if (finishReason === "length") {
        if (!primaryPresent) {
            logger.warn(
                { choice, usage },
                `${logTag} Token limit reached during reasoning before generating JSON content`
            );
            return {
                err: new AiInvalidResponseError(
                    `O modelo de IA esgotou o limite de tokens (${completionTokens || maxTokens} tokens) durante o raciocínio antes de gerar o conteúdo JSON. Recomendamos utilizar o modelo 'deepseek-chat' (DeepSeek V3) para geração direta e rápida sem gasto excessivo com thinking.`
                )
            };
        }

        logger.warn(
            { finishReason, completionTokens, tail: rawContent?.slice(-120) },
            `${logTag} Response was truncated at token limit`
        );
        return {
            err: new AiInvalidResponseError(
                `A resposta da IA foi cortada ao atingir o limite de tokens (${completionTokens || maxTokens} tokens). Recomendamos utilizar o modelo 'deepseek-chat' para geração completa sem cortes.`
            )
        };
    }

    if (!rawContent) {
        logger.warn({ choice, usage }, `${logTag} Empty choice received`);
        return {
            err: new AiInvalidResponseError(emptyErrorMessage)
        };
    }

    if (!primaryPresent && !rawContent.includes("{")) {
        logger.warn(
            { choice, usage, preview: rawContent.slice(0, 200) },
            `${logTag} Provider returned reasoning-only prose without JSON object`
        );
        return {
            err: new AiInvalidResponseError(
                `O modelo de IA retornou apenas texto de raciocínio sem gerar o JSON final (${completionTokens || maxTokens} tokens). Tente novamente ou utilize o modelo 'deepseek-chat'.`
            )
        };
    }

    return { data: rawContent };
}


async function postToChatEndpointWithFormatFallback(
    targetUrl: string,
    payload: Record<string, unknown>,
    headers: Record<string, string>,
    timeoutMs: number
) {
    let currentPayload: Record<string, unknown> = { ...payload };

    for (let attempt = 0; attempt < 6; attempt++) {
        try {
            return await axios.post(targetUrl, currentPayload, { headers, timeout: timeoutMs });
        } catch (err: unknown) {
            if (!isAxiosError(err) || err.response?.status !== 400) {
                throw err;
            }

            const maxTokensCheck = isMaxTokens400Error(err);
            if (maxTokensCheck.matched && typeof currentPayload.max_tokens === "number") {
                const nextMaxTokens = resolveFallbackMaxTokens(
                    currentPayload.max_tokens,
                    maxTokensCheck.detail
                );
                if (nextMaxTokens !== null) {
                    logger.warn(
                        {
                            previousMaxTokens: currentPayload.max_tokens,
                            fallbackMaxTokens: nextMaxTokens,
                            detail: maxTokensCheck.detail
                        },
                        "[OpenAI-Compatible] Provider rejected max_tokens; retrying with lower limit"
                    );
                    currentPayload = { ...currentPayload, max_tokens: nextMaxTokens };
                    continue;
                }
            }

            if ("response_format" in currentPayload) {
                const payloadWithoutFormat = { ...currentPayload };
                delete payloadWithoutFormat.response_format;
                currentPayload = payloadWithoutFormat;
                continue;
            }

            throw err;
        }
    }

    return await axios.post(targetUrl, currentPayload, { headers, timeout: timeoutMs });
}

export async function postChatCompletionsWithFallback(
    baseUrl: string,
    apiKey: string,
    payload: Record<string, unknown>,
    timeoutMs = 120000
) {
    const cleanBase = normalizeBaseUrl(baseUrl);
    const headers = buildAuthHeaders(apiKey);
    const primaryUrl = `${cleanBase}/chat/completions`;

    let response;
    try {
        response = await postToChatEndpointWithFormatFallback(primaryUrl, payload, headers, timeoutMs);
    } catch (err: unknown) {
        // Se o usuário informou http://localhost:20128 sem /v1 e recebeu 404, tenta com /v1
        if (isAxiosError(err) && err.response?.status === 404 && !cleanBase.endsWith("/v1")) {
            const fallbackUrl = `${cleanBase}/v1/chat/completions`;
            response = await postToChatEndpointWithFormatFallback(fallbackUrl, payload, headers, timeoutMs);
        } else {
            throw err;
        }
    }

    // Telemetria do DeepSeek: rastreia consumo e eficácia do Context Caching
    const usage = (response?.data as { usage?: TokenUsageLike })?.usage;
    if (usage) {
        logger.info(
            {
                model: payload.model,
                prompt_tokens: usage.prompt_tokens,
                completion_tokens: usage.completion_tokens,
                total_tokens: usage.total_tokens,
                prompt_cache_hit_tokens: usage.prompt_cache_hit_tokens || 0,
                prompt_cache_miss_tokens: usage.prompt_cache_miss_tokens || 0
            },
            "DeepSeek Token Usage & Context Cache Telemetry"
        );
    }

    return response;
}

export async function fetchOpenAICompatibleModels(params: {
    apiKey?: string;
    baseUrl: string;
}): Promise<string[]> {
    const cleanBase = normalizeBaseUrl(params.baseUrl);
    if (!cleanBase) {
        throw new ConfigurationError("Informe uma Base URL válida para listar os modelos.");
    }

    const headers = buildAuthHeaders(params.apiKey);
    let response;

    try {
        response = await axios.get(`${cleanBase}/models`, { headers, timeout: 15000 });
    } catch (err: unknown) {
        if (isAxiosError(err) && err.response?.status === 404 && !cleanBase.endsWith("/v1")) {
            response = await axios.get(`${cleanBase}/v1/models`, { headers, timeout: 15000 });
        } else {
            throw new ConfigurationError(extractAxiosErrorDetail(err));
        }
    }

    const rawList = Array.isArray(response.data?.data)
        ? response.data.data
        : Array.isArray(response.data?.models)
        ? response.data.models
        : Array.isArray(response.data)
        ? response.data
        : [];

    const models: string[] = rawList
        .map((item: unknown) => typeof item === "string" ? item : (item as { id?: unknown; name?: unknown })?.id || (item as { id?: unknown; name?: unknown })?.name)
        .filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0);

    return Array.from(new Set(models)).sort((a, b) => a.localeCompare(b));
}

export async function testOpenAICompatibleConnection(params: {
    apiKey: string;
    model: string;
    baseUrl: string;
}): Promise<{ ok: boolean; message: string }> {
    const { apiKey, model, baseUrl } = params;
    const cleanBase = normalizeBaseUrl(baseUrl);

    if (!cleanBase) {
        return { ok: false, message: "A Base URL é obrigatória para este provedor." };
    }

    try {
        await postChatCompletionsWithFallback(
            cleanBase,
            apiKey,
            {
                model: model.trim() || "gpt-4o-mini",
                messages: [{ role: "user", content: "Responda apenas: OK" }],
                max_tokens: 5
            },
            20000
        );

        return {
            ok: true,
            message: `Conexão estabelecida com sucesso usando o modelo "${model}"!`
        };
    } catch (err: unknown) {
        const detail = extractAxiosErrorDetail(err);
        return {
            ok: false,
            message: `Falha ao testar conexão: ${detail}`
        };
    }
}
