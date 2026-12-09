import type { CVData } from "../resume/resume.types";
import type { NormalizedJobDescription } from "../jobs/normalized-job-description.types";

/** Porta de enfileiramento: a camada application não conhece BullMQ/Redis. Todo job carrega o dono. */
export interface ITaskEnqueuer {
    enqueueLinkedinTailor(userId: string, taskId: string, linkedinJobId: string, cv: CVData): Promise<void>;
    enqueueAiTailor(userId: string, taskId: string, cv: CVData, job: NormalizedJobDescription): Promise<void>;
    enqueueResumeParse(userId: string, taskId: string, rawResumeText: string): Promise<void>;
}
