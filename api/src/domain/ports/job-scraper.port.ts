import type { Result } from "../../shared/result";
import type { ScrapingError } from "../errors/scraping.error";
import type { ScrapedJobData } from "../jobs/normalized-job-description.types";

/** Extrai (somente) os dados brutos de uma vaga externa. Nunca chama IA. */
export interface IJobScraper {
    scrapeJob(linkedinJobId: string): Promise<Result<ScrapingError, ScrapedJobData>>;
    shutdown(): Promise<void>;
}
