import type { CVData, TargetedCuration } from "../resume/resume.types";

export type TaskStatus = "PENDING" | "EXTRACTING_LINKEDIN" | "EXTRACTING_AI" | "DONE" | "FAILED";

export interface Task {
    id: string;
    userId: string;
    status: TaskStatus;
    linkedinJobId: string;
    rawHtml: string | null;
    rawResumeText?: string | null;
    jobTitle?: string | null;
    jobDescription?: string | null;
    cv: CVData | null;
    /** Resultados de tailoring vivem em `curationResult`; `enrichedCV` é usado apenas pelo parse de arquivo. */
    enrichedCV: Omit<CVData, "style"> | null;
    curationResult?: TargetedCuration | null;
    errorMessage: string | null;
    createdAt: number;
    updatedAt: number;
}

export interface TaskResponseDTO {
    id: string;
    status: TaskStatus;
    linkedinJobId: string;
    enrichedCV: Omit<CVData, "style"> | null;
    curationResult?: TargetedCuration | null;
    errorMessage: string | null;
    updatedAt: number;
}
