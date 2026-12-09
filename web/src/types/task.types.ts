import type { CVData, TargetedCuration } from "./cv.model";

export type TaskStatus = "PENDING" | "EXTRACTING_LINKEDIN" | "EXTRACTING_AI" | "DONE" | "FAILED";

export interface TaskResponse {
    id: string;
    status: TaskStatus;
    linkedinJobId: string;
    /** Preenchido apenas pelo fluxo de parse de arquivo. Tailoring usa `curationResult`. */
    enrichedCV: Omit<CVData, "style"> | null;
    curationResult?: TargetedCuration | null;
    errorMessage: string | null;
    updatedAt: number;
}
