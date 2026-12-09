import { apiClient, toApiError, type ApiError } from "../../../services/http-client";

export type AIProviderType = "gemini" | "openai" | "openai-compatible";
export type SettingsError = ApiError;

export interface PublicSettings {
    isConfigured: boolean;
    provider: AIProviderType;
    model: string;
    baseUrl: string;
    hasApiKey: boolean;
    apiKeyPreview: string | null;
    updatedAt: number | null;
}

export interface UpdateSettingsPayload {
    provider: AIProviderType;
    apiKey?: string;
    model: string;
    baseUrl?: string;
}

export interface TestConnectionPayload {
    provider: AIProviderType;
    apiKey?: string;
    model?: string;
    baseUrl?: string;
}

export interface TestConnectionResponse {
    ok: boolean;
    message: string;
    provider: AIProviderType;
    model: string;
}

export interface ListModelsPayload {
    provider: AIProviderType;
    apiKey?: string;
    baseUrl?: string;
}

export async function getSettings(): Promise<Result<SettingsError, PublicSettings>> {
    try {
        const response = await apiClient.get<PublicSettings>("/settings");
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Não foi possível conectar ao servidor da API. Verifique se o backend está em execução.") };
    }
}

export async function updateSettings(
    payload: UpdateSettingsPayload
): Promise<Result<SettingsError, PublicSettings>> {
    try {
        const response = await apiClient.put<PublicSettings>("/settings", payload);
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Dados de configuração inválidos.") };
    }
}

export async function testSettingsConnection(
    payload: TestConnectionPayload
): Promise<Result<SettingsError, TestConnectionResponse>> {
    try {
        const response = await apiClient.post<TestConnectionResponse>("/settings/test", payload);
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error) };
    }
}

export async function fetchProviderModels(
    payload: ListModelsPayload
): Promise<Result<SettingsError, string[]>> {
    try {
        const response = await apiClient.post<{ models: string[] }>("/settings/models", payload);
        return { data: response.data.models };
    } catch (error) {
        return { err: toApiError(error) };
    }
}
