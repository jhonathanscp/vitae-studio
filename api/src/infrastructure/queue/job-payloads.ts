import type { CVData } from "../../domain/resume/resume.types";
import type { NormalizedJobDescription } from "../../domain/jobs/normalized-job-description.types";

export interface LinkedinJobPayload {
    taskId: string;
    userId: string;
    linkedinJobId: string;
    cv: CVData;
}

/**
 * Payloads da fila de IA discriminados por `kind`, sempre com `userId`.
 * As formas legadas (sem `kind`/`userId`) são mantidas apenas para o worker
 * reconhecer jobs antigos retidos no Redis e falhá-los com erro claro.
 */
export type AiJobPayload =
    | { kind: "tailor"; taskId: string; userId: string; cv: CVData; job: NormalizedJobDescription }
    | { kind: "parse-resume"; taskId: string; userId: string; rawResumeText: string }
    | { taskId: string; rawHtml: string; cv: CVData }
    | { taskId: string; rawResumeText: string }
    | { taskId: string; jobCuration: NormalizedJobDescription; cv: CVData };
