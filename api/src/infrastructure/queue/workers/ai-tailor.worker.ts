import { UnrecoverableError, type Job } from "bullmq";
import type { TaskLifecycleService } from "../../../application/use-cases/task-lifecycle.service";
import type { TailorResumeFromTextUseCase } from "../../../application/use-cases/tailor-resume-from-text.use-case";
import type { ParseResumeUseCase } from "../../../application/use-cases/parse-resume.use-case";
import type { NormalizedJobDescription } from "../../../domain/jobs/normalized-job-description.types";
import { formatScrapedLinkedinJob } from "../../../application/formatters/linkedin-job.formatter";
import type { AiJobPayload } from "../job-payloads";
import { handleWorkerError, isQuotaError } from "./worker-error";

/** Normaliza payloads atuais e legados (pré-unificação) para a forma discriminada. */
function resolvePayload(data: AiJobPayload): NormalizedJobDescription | { rawResumeText: string } | null {
    if ("kind" in data && data.kind === "parse-resume") {
        return { rawResumeText: data.rawResumeText };
    }
    if ("kind" in data && data.kind === "tailor") {
        return data.job;
    }
    if ("jobCuration" in data && data.jobCuration) {
        return data.jobCuration;
    }
    if ("rawHtml" in data && data.rawHtml && "cv" in data && data.cv) {
        // Job legado do LinkedIn retido no Redis: formata e unifica.
        const linkedinJobId = "rawHtml";
        return formatScrapedLinkedinJob({ linkedinJobId, rawHtml: data.rawHtml });
    }
    if ("rawResumeText" in data && typeof data.rawResumeText === "string") {
        return { rawResumeText: data.rawResumeText };
    }
    return null;
}

function isParsePayload(
    resolved: NormalizedJobDescription | { rawResumeText: string }
): resolved is { rawResumeText: string } {
    return "rawResumeText" in resolved;
}

/** Worker fino da fila de IA: delega tailoring/parse aos casos de uso. */
export function createAiTailorHandler(deps: {
    tasks: TaskLifecycleService;
    tailorFromText: TailorResumeFromTextUseCase;
    parseResume: ParseResumeUseCase;
}) {
    return async (job: Job<AiJobPayload>): Promise<void> => {
        const { taskId } = job.data;
        const userId = "userId" in job.data && job.data.userId ? job.data.userId : null;

        if (!userId) {
            // Job legado (pré-autenticação) retido no Redis: sem dono não há config utilizável.
            throw new UnrecoverableError(
                "Job de IA legado sem usuário associado (anterior à autenticação). Refaça a solicitação."
            );
        }

        const resolved = resolvePayload(job.data);

        if (!resolved) {
            const message = "Payload de job de IA inválido (formato desconhecido).";
            await deps.tasks.updateTask(userId, taskId, { status: "FAILED", errorMessage: message });
            throw new UnrecoverableError(message);
        }

        if (job.attemptsMade === 0) {
            await deps.tasks.updateTask(userId, taskId, { status: "EXTRACTING_AI" });
        }

        if (isParsePayload(resolved)) {
            const result = await deps.parseResume.execute({ userId, rawResumeText: resolved.rawResumeText });
            if (result.err) {
                return handleWorkerError(result.err, "Extração de currículo por IA", userId, taskId, job, deps.tasks, {
                    recoverable: isQuotaError(result.err)
                });
            }
            await deps.tasks.updateTask(userId, taskId, {
                status: "DONE",
                enrichedCV: result.data,
                errorMessage: null
            });
            return;
        }

        const cv =
            "cv" in job.data
                ? job.data.cv
                : null;
        if (!cv) {
            const message = "Payload de tailoring sem currículo (formato inválido).";
            await deps.tasks.updateTask(userId, taskId, { status: "FAILED", errorMessage: message });
            throw new UnrecoverableError(message);
        }

        const result = await deps.tailorFromText.execute({ userId, cv, job: resolved });
        if (result.err) {
            return handleWorkerError(result.err, "Curadoria de vaga por IA", userId, taskId, job, deps.tasks, {
                recoverable: isQuotaError(result.err)
            });
        }

        // Contrato unificado: resultado sempre em curationResult.
        await deps.tasks.updateTask(userId, taskId, {
            status: "DONE",
            curationResult: result.data,
            enrichedCV: null,
            errorMessage: null
        });
    };
}
