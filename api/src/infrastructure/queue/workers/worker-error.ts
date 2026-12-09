import { UnrecoverableError, type Job } from "bullmq";
import { logger } from "../../../shared/logger";
import { AiQuotaExhaustedError } from "../../../domain/errors/ai-provider.error";
import type { TaskLifecycleService } from "../../../application/use-cases/task-lifecycle.service";

interface WorkerJobLike {
    attemptsMade: number;
    opts: { attempts?: number };
}

/**
 * Política única de erro dos workers:
 * - recuperável (quota do provedor / scraping): BullMQ retenta; FAILED só na última tentativa.
 * - não recuperável: FAILED imediato + UnrecoverableError (sem retry).
 */
export async function handleWorkerError(
    err: Error,
    actionLabel: string,
    userId: string,
    taskId: string,
    job: Job<unknown> | WorkerJobLike,
    tasks: TaskLifecycleService,
    options: { recoverable: boolean }
): Promise<never> {
    const attemptsLimit = job.opts.attempts || 1;
    const isLastAttempt = job.attemptsMade >= attemptsLimit - 1;

    logger.warn(err, `${actionLabel} falhou para a Task ${taskId} (Tentativa ${job.attemptsMade + 1}/${attemptsLimit})`);

    if (!options.recoverable || isLastAttempt) {
        const errorMessage = isLastAttempt
            ? `${actionLabel} falhou definitivamente após ${attemptsLimit} tentativas: ${err.message}`
            : `Falha na ${actionLabel.toLowerCase()}: ${err.message}`;

        await tasks.updateTask(userId, taskId, { status: "FAILED", errorMessage });

        if (!options.recoverable) {
            throw new UnrecoverableError(err.message);
        }
    } else {
        await tasks.updateTask(userId, taskId, {
            errorMessage: `Tentativa ${job.attemptsMade + 1} falhou: ${err.message}. Aguardando retry...`
        });
    }

    throw err;
}

export function isQuotaError(err: Error): boolean {
    return err instanceof AiQuotaExhaustedError;
}
