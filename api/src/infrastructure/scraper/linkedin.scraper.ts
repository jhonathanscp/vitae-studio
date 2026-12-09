import type { IJobScraper } from "../../domain/ports/job-scraper.port";
import type { ScrapedJobData } from "../../domain/jobs/normalized-job-description.types";
import { LinkedInScrapingError, type ScrapingError } from "../../domain/errors/scraping.error";
import type { Result } from "../../shared/result";
import { getClusterInstance, shutdownCluster } from "./puppeteer-cluster";

/**
 * Adaptador Puppeteer Stealth: única responsabilidade é extrair os
 * dados brutos da vaga. Normalização para o prompt unificado acontece
 * depois, em `application/formatters/linkedin-job.formatter`.
 */
export class LinkedinScraper implements IJobScraper {
    async scrapeJob(linkedinJobId: string): Promise<Result<ScrapingError, ScrapedJobData>> {
        try {
            const cluster = await getClusterInstance();

            const scraped = await cluster.execute(linkedinJobId, async ({ page, data: code }) => {
                await page.goto(`https://www.linkedin.com/jobs/view/${code}/`, {
                    waitUntil: "domcontentloaded",
                    timeout: 30000
                });

                const extracted = await page.evaluate(() => {
                    const textOf = (selector: string): string | undefined => {
                        const el = document.querySelector(selector);
                        const text = el?.textContent?.replace(/\s+/g, " ").trim();
                        return text ? text : undefined;
                    };

                    const section = document.querySelector("main section");
                    return {
                        rawHtml: section ? section.outerHTML : "",
                        roleTitle:
                            textOf("h1") ??
                            textOf(".job-view-title-card__title-module h1") ??
                            textOf(".top-card-layout__title"),
                        company:
                            textOf(".top-card__company-name a") ??
                            textOf(".job-details-jobs-unified-top-card__company-name a") ??
                            textOf('a[href*="/company/"]')
                    };
                });

                if (!extracted.rawHtml) {
                    throw new Error("Não foi possível encontrar a seção com os dados da vaga");
                }
                return extracted;
            });

            return {
                data: {
                    linkedinJobId,
                    rawHtml: scraped.rawHtml,
                    roleTitle: scraped.roleTitle,
                    company: scraped.company
                }
            };
        } catch (error) {
            const message = error instanceof Error ? error.message : "Falha desconhecida no Scraper do LinkedIn";
            return { err: new LinkedInScrapingError(message) };
        }
    }

    async shutdown(): Promise<void> {
        await shutdownCluster();
    }
}
