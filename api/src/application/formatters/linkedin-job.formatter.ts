import type {
    NormalizedJobDescription,
    ScrapedJobData
} from "../../domain/jobs/normalized-job-description.types";
import { cleanJobDescription } from "../text/text-sanitizer";

const GENERIC_HEADINGS = new Set([
    "about the job", "sobre a vaga", "descrição da vaga", "job description",
    "vaga", "job", "sobre o cargo"
]);

function decodeEntities(text: string): string {
    return text
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
}

function stripTags(fragment: string): string {
    return decodeEntities(fragment.replace(/<[^>]+>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
}

function firstHeadingText(html: string): string | undefined {
    for (const tag of ["h1", "h2"]) {
        const match = html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
        if (!match) continue;
        const text = stripTags(match[1]);
        if (text && !GENERIC_HEADINGS.has(text.toLowerCase())) {
            return text;
        }
    }
    return undefined;
}

function companyFromHtml(html: string): string | undefined {
    const match = html.match(/<a\b[^>]*href="[^"]*\/company\/[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    return match ? stripTags(match[1]) || undefined : undefined;
}

/**
 * Converte a saída bruta do scraper do LinkedIn no formato exato
 * consumido pelo prompt unificado (`NormalizedJobDescription`).
 * Função pura: sem IA, sem rede.
 */
export function formatScrapedLinkedinJob(scraped: ScrapedJobData): NormalizedJobDescription {
    const roleTitle =
        scraped.roleTitle?.trim() ||
        firstHeadingText(scraped.rawHtml) ||
        `Vaga de LinkedIn #${scraped.linkedinJobId}`;

    return {
        roleTitle,
        company: scraped.company?.trim() || companyFromHtml(scraped.rawHtml),
        jobDescription: cleanJobDescription(scraped.rawHtml, Infinity)
    };
}
