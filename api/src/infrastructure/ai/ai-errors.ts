import { isAxiosError } from "axios";
import { ApiError } from "@google/genai";
import { AiInvalidResponseError, AiQuotaExhaustedError } from "../../domain/errors/ai-provider.error";
import { ConfigurationError } from "../../domain/errors/configuration.error";

export function extractAxiosErrorDetail(error: unknown): string {
    if (isAxiosError(error)) {
        const data = error.response?.data as { error?: { message?: string; param?: string } | string; message?: string } | undefined;
        const apiMsg =
            (typeof data?.error === "object" ? data.error?.message : undefined) ||
            (typeof data?.error === "string" ? data.error : null) ||
            data?.message ||
            error.message;
        return String(apiMsg || "Erro na comunicação com o provedor de IA.");
    }
    return error instanceof Error ? error.message : "Erro desconhecido no provedor de IA.";
}

export function extractGeminiErrorMessage(err: unknown): string {
    const raw = String((err as Error)?.message || "");
    try {
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed?.error?.message) {
                return String(parsed.error.message);
            }
        }
    } catch {
        // ignore JSON parse error
    }
    return raw || "Erro desconhecido na comunicação com a API do Gemini.";
}

export function mapOpenAiError(
    error: unknown
): { err: AiQuotaExhaustedError | AiInvalidResponseError | ConfigurationError } {
    if (error instanceof ConfigurationError) {
        return { err: error };
    }

    if (isAxiosError(error)) {
        const status = error.response?.status;
        const detail = extractAxiosErrorDetail(error);

        if (status === 429) {
            return { err: new AiQuotaExhaustedError(`Limite de taxa (429) atingido no provedor de IA: ${detail}`) };
        }

        if (status === 401 || status === 403) {
            return { err: new ConfigurationError(`Falha de autenticação (${status}) no provedor de IA: verifique sua API Key. (${detail})`) };
        }

        if (status === 404) {
            return { err: new ConfigurationError(`Endpoint ou modelo não encontrado (404) em ${error.config?.url || "baseUrl"}: ${detail}`) };
        }

        if (!error.response) {
            return { err: new ConfigurationError(`Não foi possível conectar ao endpoint de IA (${error.message}). Verifique se a Base URL está correta e acessível.`) };
        }

        return { err: new AiInvalidResponseError(`Erro HTTP ${status} do provedor de IA: ${detail}`) };
    }

    const msg = error instanceof Error ? error.message : "Erro ao processar resposta JSON da IA.";
    return { err: new AiInvalidResponseError(msg) };
}

export function mapGeminiError(error: unknown) {
    if (error instanceof ConfigurationError) {
        return { err: error };
    }

    const errorMsg = String((error as Error)?.message || "");

    if (error instanceof ApiError && error.status === 429) {
        return { err: new AiQuotaExhaustedError() };
    }

    if (errorMsg.includes("429") || errorMsg.includes("quota") || errorMsg.includes("RESOURCE_EXHAUSTED")) {
        return { err: new AiQuotaExhaustedError() };
    }

    if (
        errorMsg.includes("504") ||
        errorMsg.includes("DEADLINE_EXCEEDED") ||
        errorMsg.includes("aborted") ||
        errorMsg.includes("timeout")
    ) {
        return {
            err: new AiInvalidResponseError(
                "O modelo do Gemini demorou muito para responder e expirou o tempo limite. Recomendamos selecionar um modelo mais ágil (como gemini-3.5-flash-lite ou gemini-2.5-flash) nas configurações."
            )
        };
    }

    if (errorMsg.includes("503") || errorMsg.includes("high demand") || errorMsg.includes("UNAVAILABLE")) {
        return {
            err: new AiInvalidResponseError(
                "O modelo do Gemini está com alta demanda momentânea nos servidores da Google. Tente novamente em instantes ou utilize o modelo gemini-3.5-flash-lite."
            )
        };
    }

    if (error instanceof ApiError && (error.status === 400 || error.status === 401 || error.status === 403)) {
        return { err: new ConfigurationError(`Erro de configuração/autenticação no Gemini (${error.status}): ${error.message}`) };
    }

    return { err: new AiInvalidResponseError((error as Error)?.message || "Erro desconhecido na integração com o Gemini") };
}
