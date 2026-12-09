import type { CVData } from "../types/cv.model";
import type { TaskResponse } from "../types/task.types";
import { apiClient, toApiError, type ApiError } from "./http-client";

export type { TaskResponse } from "../types/task.types";
export type TaskError = ApiError;

export type JobDescriptionInput = {
    roleTitle: string;
    jobDescription: string;
    company?: string;
};

/** LinkedIn: backend scrapeia + normaliza e roda o MESMO pipeline do texto. */
export async function createLinkedinTailorTask(
    linkedinJobId: string,
    cv: CVData
): Promise<Result<ApiError, TaskResponse>> {
    try {
        const response = await apiClient.post<TaskResponse>("/tasks", { linkedinJobId, cv });
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Servidor do enriquecimento enfrentou um erro interno e está indisponível.") };
    }
}

export async function createCurateTask(
    job: JobDescriptionInput,
    cv: CVData
): Promise<Result<ApiError, TaskResponse>> {
    try {
        const response = await apiClient.post<TaskResponse>("/tasks/curate", { job, cv });
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error) };
    }
}

export async function createResumeParseTask(file: File): Promise<Result<ApiError, TaskResponse>> {
    try {
        const formData = new FormData();
        formData.append("file", file);
        const response = await apiClient.post<TaskResponse>("/tasks/parse-resume", formData, {
            headers: { "Content-Type": "multipart/form-data" },
            timeout: 30000
        });
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Arquivo inválido ou não pôde ser processado. Verifique o formato enviado.") };
    }
}

export async function getTask(taskId: string): Promise<Result<ApiError, TaskResponse>> {
    try {
        const response = await apiClient.get<TaskResponse>(`/tasks/${taskId}`);
        return { data: response.data };
    } catch (error) {
        return { err: toApiError(error, "Tarefa não encontrada no servidor.") };
    }
}
