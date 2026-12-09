/** Normaliza a base URL de um gateway OpenAI-compatível (sem sufixos de endpoint). */
export function normalizeBaseUrl(baseUrl: string): string {
    return baseUrl
        .trim()
        .replace(/\/+$/, "")
        .replace(/\/chat\/completions$/i, "")
        .replace(/\/models$/i, "")
        .replace(/\/+$/, "");
}
