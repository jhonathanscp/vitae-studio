import type { AIProviderType } from "./ai-provider.types";

export interface AppSettings {
    provider: AIProviderType;
    apiKey: string;
    model: string;
    baseUrl?: string;
    updatedAt: number;
}

export interface PublicSettingsDTO {
    isConfigured: boolean;
    provider: AIProviderType;
    model: string;
    baseUrl: string;
    hasApiKey: boolean;
    apiKeyPreview: string | null;
    updatedAt: number | null;
}

export interface UpdateSettingsDTO {
    provider: AIProviderType;
    apiKey?: string;
    model: string;
    baseUrl?: string;
}

export interface TestConnectionDTO {
    provider: AIProviderType;
    apiKey?: string;
    model?: string;
    baseUrl?: string;
}

export interface TestConnectionResponseDTO {
    ok: boolean;
    message: string;
    provider: AIProviderType;
    model: string;
}

export interface ListModelsDTO {
    provider: AIProviderType;
    apiKey?: string;
    baseUrl?: string;
}

export interface ListModelsResponseDTO {
    models: string[];
}
