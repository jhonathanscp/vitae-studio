import { UnrecoverableError, type Job } from "bullmq";
import type { TaskLifecycleService } from "../../../application/use-cases/task-lifecycle.service";
import type { TailorResumeFromLinkedInUseCase } from "../../../application/use-cases/tailor-resume-from-linkedin.use-case";
import type { ITaskEnqueuer } from "../../../domain/ports/task-enqueuer.port";
import type { LinkedinJobPayload } from "../job-payloads";
import { handleWorkerError } from "./worker-error";

/**
 * Worker fino: scrapeia + normaliza (via caso de uso) e enfileira o
 * job de IA. Nenhum prompt é montado aqui.
 */
export function createLinkedinTailorHandler(deps: {
    tasks: TaskLifecycleService;
    tailorFromLinkedIn: TailorResumeFromLinkedInUseCase;
    enqueuer: ITaskEnqueuer;
}) {
    return async (job: Job<LinkedinJobPayload>): Promise<void> => {
        const { taskId, userId, linkedinJobId, cv } = job.data;

        if (!userId) {
            throw new UnrecoverableError(
                "Job do LinkedIn legado sem usuário associado (anterior à autenticação). Refaça a solicitação."
            );
        }

        if (job.attemptsMade === 0) {
            await deps.tasks.updateTask(userId, taskId, { status: "EXTRACTING_LINKEDIN" });
        }

        const extracted = await deps.tailorFromLinkedIn.extractJobDescription(linkedinJobId);
        if (extracted.err) {
            return handleWorkerError(extracted.err, "Scraping do LinkedIn", userId, taskId, job, deps.tasks, {
                recoverable: true
            });
        }

        const normalized = extracted.data;
        await deps.tasks.updateTask(userId, taskId, {
            status: "EXTRACTING_AI",
            jobTitle: normalized.roleTitle,
            jobDescription: normalized.jobDescription,
            errorMessage: null
        });

        await deps.enqueuer.enqueueAiTailor(userId, taskId, cv, normalized);
    };
}
