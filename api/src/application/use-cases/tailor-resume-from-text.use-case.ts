import type { CVData, TargetedCuration } from "../../domain/resume/resume.types";
import type { NormalizedJobDescription } from "../../domain/jobs/normalized-job-description.types";
import { AiInvalidResponseError, type AiProviderError } from "../../domain/errors/ai-provider.error";
import type { Result } from "../../shared/result";
import {
    CURATION_SYSTEM_PROMPT_EN,
    buildCurationUserPayload
} from "../prompts/tailor-resume.prompt";
import { cleanJobDescription } from "../text/text-sanitizer";
import { normalizeCuratedResult } from "../ai-response/normalizers";
import type { ManageAiConfigUseCase } from "./manage-ai-config.use-case";
import type { IAiProviderFactory } from "../../domain/ports/ai-provider.port";

/**
 * ÚNICO caminho de tailoring por IA: recebe o currículo + a vaga já
 * normalizada (texto colado ou saída do formatter do LinkedIn),
 * monta o prompt unificado e normaliza a resposta do provedor.
 */
export class TailorResumeFromTextUseCase {
    constructor(
        private readonly aiConfig: ManageAiConfigUseCase,
        private readonly providerFactory: IAiProviderFactory
    ) {}

    async execute(input: {
        userId: string;
        cv: CVData;
        job: NormalizedJobDescription;
    }): Promise<Result<AiProviderError, TargetedCuration>> {
        const { userId, cv, job } = input;

        const configResult = await this.aiConfig.resolveCurrentConfig(userId);
        if (configResult.err) {
            return { err: configResult.err };
        }

        const sanitizedJob: NormalizedJobDescription = {
            ...job,
            jobDescription: cleanJobDescription(job.jobDescription, Infinity)
        };

        const provider = this.providerFactory.getProvider(configResult.data.provider);
        const rawResult = await provider.completeJson({
            systemPrompt: CURATION_SYSTEM_PROMPT_EN,
            userPrompt: buildCurationUserPayload(cv, sanitizedJob),
            config: configResult.data,
            schemaKind: "curation",
            temperature: 0.3
        });
        if (rawResult.err) {
            return { err: rawResult.err };
        }

        const raw = rawResult.data as Record<string, unknown>;
        const returnedExpList = Array.isArray(raw?.experienceCuration)
            ? raw.experienceCuration
            : Array.isArray(raw?.experience)
              ? raw.experience
              : [];
        if (cv.experience.length > 0 && returnedExpList.length === 0) {
            return {
                err: new AiInvalidResponseError(
                    "A IA não retornou a reescrita das experiências profissionais (payload incompleto). Tente novamente."
                )
            };
        }

        return { data: normalizeCuratedResult(raw, cv, job) };
    }
}
