import axios, { isAxiosError, type InternalAxiosRequestConfig } from "axios";
import type { AuthSessionResponse } from "../types/user.types";

const rawApiUrl = (import.meta.env.VITE_API_URL || "").trim();

export const API_BASE_URL = (
    rawApiUrl || (import.meta.env.DEV ? "http://localhost:3000" : "/api")
).replace(/\/+$/, "");

export const apiClient = axios.create({
    baseURL: API_BASE_URL,
    timeout: 15000,
    withCredentials: true
});

export interface ApiError {
    code: "network-error" | "api-unavailable" | "bad-request" | "not-found" | "server-error" | "unknown-error";
    message: string;
}

export function getApiErrorMessage(error: unknown, fallback = "Erro desconhecido na requisição."): string {
    if (isAxiosError(error)) {
        const data = error.response?.data as { error?: string; message?: string } | undefined;
        return data?.error || data?.message || error.message || fallback;
    }
    return error instanceof Error ? error.message : fallback;
}

/** Mapeamento único de erros HTTP do backend para o formato consumido pelas telas. */
export function toApiError(error: unknown, fallbackMessage = "Erro inesperado na resposta do servidor."): ApiError {
    if (isAxiosError(error)) {
        if (!error.response) {
            return {
                code: "network-error",
                message: "Não foi possível conectar ao servidor. Verifique sua conexão ou se a API está rodando."
            };
        }

        const status = error.response.status;
        const message = getApiErrorMessage(error, fallbackMessage);

        if (status === 400 || status === 413 || status === 415 || status === 422) {
            return { code: "bad-request", message };
        }
        if (status === 404) {
            return { code: "not-found", message };
        }
        if (status >= 500) {
            return { code: "server-error", message };
        }
        return { code: "unknown-error", message };
    }

    return {
        code: "unknown-error",
        message: error instanceof Error ? error.message : fallbackMessage
    };
}

// ---------------------------------------------------------------------------
// Sessão: access token apenas em memória + refresh via cookie httpOnly.
// Requisições concorrentes que recebem 401 aguardam o MESMO refresh
// (single-flight) e são repetidas uma única vez com o novo token.
// ---------------------------------------------------------------------------

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
    _retry?: boolean;
    skipAuthRefresh?: boolean;
}

let accessToken: string | null = null;
let refreshPromise: Promise<AuthSessionResponse | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
    accessToken = token;
}

export function getAccessToken(): string | null {
    return accessToken;
}

export function setOnSessionExpired(handler: (() => void) | null): void {
    onSessionExpired = handler;
}

/** Renova a sessão via cookie de refresh (single-flight). Retorna a nova sessão ou null. */
export function refreshAccessToken(): Promise<AuthSessionResponse | null> {
    if (!refreshPromise) {
        refreshPromise = (async (): Promise<AuthSessionResponse | null> => {
            try {
                const config: RetriableRequestConfig = {
                    headers: {} as RetriableRequestConfig["headers"],
                    skipAuthRefresh: true
                };
                const response = await apiClient.post<AuthSessionResponse>("/auth/refresh", undefined, config);
                setAccessToken(response.data.accessToken);
                return response.data;
            } catch {
                setAccessToken(null);
                onSessionExpired?.();
                return null;
            } finally {
                refreshPromise = null;
            }
        })();
    }
    return refreshPromise;
}

apiClient.interceptors.request.use((config) => {
    if (accessToken) {
        config.headers.set("Authorization", `Bearer ${accessToken}`);
    }
    return config;
});

apiClient.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
        if (!isAxiosError(error)) {
            return Promise.reject(error);
        }

        const config = error.config as RetriableRequestConfig | undefined;
        const status = error.response?.status;
        const url = config?.url ?? "";
        const isAuthEndpoint =
            url.includes("/auth/refresh") || url.includes("/auth/login") || url.includes("/auth/register");

        if (status !== 401 || !config || config._retry || config.skipAuthRefresh || isAuthEndpoint) {
            return Promise.reject(error);
        }

        config._retry = true;
        const session = await refreshAccessToken();
        if (!session) {
            return Promise.reject(error);
        }
        // O interceptor de request anexa o novo access token ao repetir.
        return apiClient.request(config);
    }
);
