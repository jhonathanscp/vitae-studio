import type { CVData, TargetedCuration } from "../../domain/resume/resume.types";
import type { NormalizedJobDescription } from "../../domain/jobs/normalized-job-description.types";
import type { IJobScraper } from "../../domain/ports/job-scraper.port";
import { ScrapingError } from "../../domain/errors/scraping.error";
import type { AiProviderError } from "../../domain/errors/ai-provider.error";
import type { Result } from "../../shared/result";
import { formatScrapedLinkedinJob } from "../formatters/linkedin-job.formatter";
import type { TailorResumeFromTextUseCase } from "./tailor-resume-from-text.use-case";

/**
 * Fluxo LinkedIn: scrapeia (somente extração), normaliza com o formatter
 * e delega ao pipeline unificado de tailoring por texto.
 */
export class TailorResumeFromLinkedInUseCase {
    constructor(
        private readonly scraper: IJobScraper,
        private readonly tailorFromText: TailorResumeFromTextUseCase
    ) {}

    async extractJobDescription(
        linkedinJobId: string
    ): Promise<Result<ScrapingError, NormalizedJobDescription>> {
        const scraped = await this.scraper.scrapeJob(linkedinJobId);
        if (scraped.err) {
            return { err: scraped.err };
        }

        const normalized = formatScrapedLinkedinJob(scraped.data);
        if (normalized.jobDescription.trim().length < 10) {
            return {
                err: new ScrapingError(
                    "Não foi possível extrair a descrição da vaga do LinkedIn (conteúdo vazio ou ilegível)."
                )
            };
        }
        return { data: normalized };
    }

    async execute(input: {
        userId: string;
        cv: CVData;
        linkedinJobId: string;
    }): Promise<Result<AiProviderError | ScrapingError, TargetedCuration>> {
        const extracted = await this.extractJobDescription(input.linkedinJobId);
        if (extracted.err) {
            return { err: extracted.err };
        }
        return this.tailorFromText.execute({ userId: input.userId, cv: input.cv, job: extracted.data });
    }
}
