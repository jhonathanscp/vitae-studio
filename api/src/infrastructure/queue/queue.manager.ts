import { Queue, Worker, type Job } from "bullmq";
import env from "../../config/env";
import { logger } from "../../shared/logger";
import type { ITaskEnqueuer } from "../../domain/ports/task-enqueuer.port";
import type { CVData } from "../../domain/resume/resume.types";
import type { NormalizedJobDescription } from "../../domain/jobs/normalized-job-description.types";
import type { AiJobPayload, LinkedinJobPayload } from "./job-payloads";

// Nomes das filas preservados: jobs aguardando/retidos no Redis continuam roteáveis.
export const LINKEDIN_QUEUE_NAME = "linkedin-extraction";
export const AI_QUEUE_NAME = "gemini-extraction";

export interface WorkerHandlers {
    linkedin: (job: Job<LinkedinJobPayload>) => Promise<void>;
    ai: (job: Job<AiJobPayload>) => Promise<void>;
}

/** Filas/workers BullMQ (criação lazy). Workers apenas invocam handlers (casos de uso). */
export class QueueManager implements ITaskEnqueuer {
    private linkedinQueue: Queue<LinkedinJobPayload> | null = null;
    private aiQueue: Queue<AiJobPayload> | null = null;
    private linkedinWorker: Worker<LinkedinJobPayload> | null = null;
    private aiWorker: Worker<AiJobPayload> | null = null;

    private connection() {
        return { host: env.REDIS_HOST, port: env.REDIS_PORT };
    }

    private getLinkedinQueue(): Queue<LinkedinJobPayload> {
        if (!this.linkedinQueue) {
            this.linkedinQueue = new Queue<LinkedinJobPayload>(LINKEDIN_QUEUE_NAME, {
                connection: this.connection(),
                defaultJobOptions: {
                    attempts: 3,
                    backoff: { type: "exponential", delay: 10000 },
                    removeOnComplete: true,
                    removeOnFail: false
                }
            });
        }
        return this.linkedinQueue;
    }

    private getAiQueue(): Queue<AiJobPayload> {
        if (!this.aiQueue) {
            this.aiQueue = new Queue<AiJobPayload>(AI_QUEUE_NAME, {
                connection: this.connection(),
                defaultJobOptions: {
                    attempts: 3,
                    backoff: { type: "exponential", delay: 15000 },
                    removeOnComplete: true,
                    removeOnFail: false
                }
            });
        }
        return this.aiQueue;
    }

    async enqueueLinkedinTailor(userId: string, taskId: string, linkedinJobId: string, cv: CVData): Promise<void> {
        await this.getLinkedinQueue().add("extract-linkedin", { taskId, userId, linkedinJobId, cv });
    }

    async enqueueAiTailor(userId: string, taskId: string, cv: CVData, job: NormalizedJobDescription): Promise<void> {
        await this.getAiQueue().add("tailor-resume", { kind: "tailor", taskId, userId, cv, job });
    }

    async enqueueResumeParse(userId: string, taskId: string, rawResumeText: string): Promise<void> {
        await this.getAiQueue().add("parse-resume", { kind: "parse-resume", taskId, userId, rawResumeText });
    }

    startWorkers(handlers: WorkerHandlers): void {
        this.linkedinWorker = new Worker<LinkedinJobPayload>(LINKEDIN_QUEUE_NAME, handlers.linkedin, {
            connection: this.connection(),
            concurrency: 2
        });

        this.aiWorker = new Worker<AiJobPayload>(AI_QUEUE_NAME, handlers.ai, {
            connection: this.connection(),
            concurrency: 1,
            limiter: { max: 5, duration: 60000 }
        });

        this.linkedinWorker.on("failed", (job, err) => {
            logger.error(err, `Linkedin Worker failed on job ${job?.id}`);
        });
        this.aiWorker.on("failed", (job, err) => {
            logger.error(err, `AI Worker failed on job ${job?.id}`);
        });
    }

    async shutdown(): Promise<void> {
        await this.linkedinWorker?.close();
        await this.aiWorker?.close();
        await this.linkedinQueue?.close();
        await this.aiQueue?.close();
    }
}
