/**
 * Descrição de vaga já normalizada para o formato esperado pelo prompt
 * unificado de tailoring (`buildCurationUserPayload`).
 * Tanto o texto colado pelo usuário quanto a saída do scraper do
 * LinkedIn (via formatter) produzem exatamente esta forma.
 */
export interface NormalizedJobDescription {
    roleTitle: string;
    jobDescription: string;
    company?: string;
}

/** HTML bruto devolvido pelo scraper, antes da normalização. */
export interface ScrapedJobData {
    linkedinJobId: string;
    rawHtml: string;
    /** Título/cargo tentado no DOM, quando presente. */
    roleTitle?: string;
    company?: string;
}
