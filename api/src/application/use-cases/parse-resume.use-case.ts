import type { CVData } from "../../domain/resume/resume.types";
import type { AiProviderError } from "../../domain/errors/ai-provider.error";
import type { Result } from "../../shared/result";
import {
    RESUME_EXTRACTION_SYSTEM_PROMPT_EN,
    buildResumeExtractionUserPayload
} from "../prompts/extract-resume.prompt";
import { normalizeExtractedCV } from "../ai-response/normalizers";
import type { ManageAiConfigUseCase } from "./manage-ai-config.use-case";
import type { IAiProviderFactory } from "../../domain/ports/ai-provider.port";

/** Extrai um currículo estruturado de texto bruto de arquivo (PDF/TXT). Fluxo próprio, fora do tailoring. */
export class ParseResumeUseCase {
    constructor(
        private readonly aiConfig: ManageAiConfigUseCase,
        private readonly providerFactory: IAiProviderFactory
    ) {}

    async execute(input: { userId: string; rawResumeText: string }): Promise<Result<AiProviderError, Omit<CVData, "style">>> {
        const { userId, rawResumeText } = input;
        const configResult = await this.aiConfig.resolveCurrentConfig(userId);
        if (configResult.err) {
            return { err: configResult.err };
        }

        const provider = this.providerFactory.getProvider(configResult.data.provider);
        const rawResult = await provider.completeJson({
            systemPrompt: RESUME_EXTRACTION_SYSTEM_PROMPT_EN,
            userPrompt: buildResumeExtractionUserPayload(rawResumeText),
            config: configResult.data,
            schemaKind: "extracted-cv",
            temperature: 0.1
        });
        if (rawResult.err) {
            return { err: rawResult.err };
        }

        return { data: normalizeExtractedCV(rawResult.data) };
    }
}
