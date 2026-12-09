import { apiClient, setAccessToken, toApiError, type ApiError } from "../../../services/http-client";
import type { AuthSessionResponse, PublicUser } from "../../../types/user.types";

export type AuthError = ApiError;
export type { AuthSessionResponse, PublicUser };

export async function login(
    email: string,
    password: string
): Promise<Result<AuthError, AuthSessionResponse>> {
    try {
        const response = await apiClient.post<AuthSessionResponse>("/auth/login", { email, password });
        setAccessToken(response.data.accessToken);
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Credenciais inválidas.") };
    }
}

export async function register(
    name: string,
    email: string,
    password: string
): Promise<Result<AuthError, AuthSessionResponse>> {
    try {
        const response = await apiClient.post<AuthSessionResponse>("/auth/register", { name, email, password });
        setAccessToken(response.data.accessToken);
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Não foi possível criar a conta.") };
    }
}

export async function fetchCurrentUser(): Promise<Result<AuthError, PublicUser>> {
    try {
        const response = await apiClient.get<PublicUser>("/auth/me");
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error) };
    }
}

/** Revoga o refresh token no servidor (cookie). Nunca lança: a limpeza local é do chamador. */
export async function logout(): Promise<void> {
    try {
        await apiClient.post("/auth/logout");
    } catch {
        // Sessão local é limpa de qualquer forma pelo AuthProvider.
    } finally {
        setAccessToken(null);
    }
}
