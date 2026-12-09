/** Extrai o ID numérico da vaga de uma URL do LinkedIn (ou valida um ID puro). */
export function extractLinkedinJobId(input: string): string | null {
    const trimmed = input.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) return trimmed;

    const currentJobMatch = trimmed.match(/[?&]currentJobId=(\d+)/i);
    if (currentJobMatch?.[1]) return currentJobMatch[1];

    const viewMatch = trimmed.match(/linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[^/?#]*-)?(\d+)/i);
    return viewMatch?.[1] ?? null;
}
