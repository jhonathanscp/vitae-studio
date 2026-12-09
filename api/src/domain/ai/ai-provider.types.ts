export type AIProviderType = "gemini" | "openai" | "openai-compatible";

export const DEFAULT_PROVIDER_MODELS: Record<AIProviderType, string> = {
    gemini: "gemini-2.5-flash",
    openai: "gpt-4o-mini",
    "openai-compatible": "gpt-4o-mini"
};

export const DEFAULT_PROVIDER_BASE_URLS: Record<AIProviderType, string> = {
    gemini: "",
    openai: "https://api.openai.com/v1",
    "openai-compatible": "http://localhost:20128/v1"
};

/** Configuração efetiva (já resolvida com defaults) de uma chamada ao provedor. */
export interface ResolvedAiProviderConfig {
    provider: AIProviderType;
    apiKey: string;
    model: string;
    baseUrl: string;
}
