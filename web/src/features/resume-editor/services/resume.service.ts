import { apiClient, toApiError, type ApiError } from "../../../services/http-client";
import type { CVData, CuratedJobResume, StyleConfig } from "../../../types/cv.model";

export interface UserResume {
    id: string;
    userId: string;
    title: string;
    isDefault: boolean;
    data: CVData;
    theme: StyleConfig;
    savedJobs: CuratedJobResume[];
    createdAt: string;
    updatedAt: string;
}

export interface SaveResumePayload {
    title?: string;
    data: CVData;
    savedJobs?: CuratedJobResume[];
}

export type ResumeError = ApiError;

export async function listResumes(): Promise<Result<ResumeError, UserResume[]>> {
    try {
        const response = await apiClient.get<UserResume[]>("/resumes");
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Não foi possível carregar seus currículos.") };
    }
}

export async function getResume(resumeId: string): Promise<Result<ResumeError, UserResume>> {
    try {
        const response = await apiClient.get<UserResume>(`/resumes/${resumeId}`);
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Currículo não encontrado.") };
    }
}

export async function createResume(payload: SaveResumePayload): Promise<Result<ResumeError, UserResume>> {
    try {
        const response = await apiClient.post<UserResume>("/resumes", payload);
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Não foi possível criar o currículo.") };
    }
}

export async function updateResume(
    resumeId: string,
    payload: SaveResumePayload
): Promise<Result<ResumeError, UserResume>> {
    try {
        const response = await apiClient.put<UserResume>(`/resumes/${resumeId}`, payload);
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Não foi possível salvar o currículo.") };
    }
}

export async function deleteResume(resumeId: string): Promise<Result<ResumeError, void>> {
    try {
        await apiClient.delete(`/resumes/${resumeId}`);
        return { data: undefined };
    } catch (error) {
        return { err: toApiError(error, "Não foi possível excluir o currículo.") };
    }
}
