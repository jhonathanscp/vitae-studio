/**
 * Higienização de descrições de vaga (HTML ou texto puro) antes do envio
 * ao provedor de IA. É a única limpeza aplicada — integral ou com teto —
 * tanto no texto colado pelo usuário quanto no HTML do LinkedIn.
 */

/**
 * Remove caracteres de controle (C0 exceto TAB/LF/CR, mais DEL), preservando
 * exatamente as faixas da regex legada. Implementado por code point para nao
 * depender de regex com caracteres de controle no fonte.
 */
export function removeControlCharacters(input: string, replacement = ""): string {
    let output = "";
    for (const char of input) {
        const code = char.codePointAt(0) ?? 0;
        const isRemoved =
            code <= 0x08 || code === 0x0b || code === 0x0c ||
            (code >= 0x0e && code <= 0x1f) || code === 0x7f;
        output += isRemoved ? replacement : char;
    }
    return output;
}

/**
 * Remove HTML tags, scripts, estilos, comentários e ruídos de marcação.
 * Converte HTML bruto do LinkedIn em texto limpo e conciso.
 * @param maxChars Limite opcional de caracteres (padrão 4000; passe Infinity para descrição integral sem pré-cortes).
 */
export function cleanJobDescription(rawHtmlOrText: string, maxChars = 4000): string {
    if (!rawHtmlOrText || typeof rawHtmlOrText !== "string") {
        return "";
    }

    let text = rawHtmlOrText;

    // Se parecer HTML, aplica remoção profunda de tags
    if (text.includes("<") && text.includes(">")) {
        text = text
            // Remove scripts, styles, svgs e iframes inteiros
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
            .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, " ")
            .replace(/<!--[\s\S]*?-->/g, " ")
            // Converte quebras de bloco e listas em newlines
            .replace(/<\/(p|div|li|h1|h2|h3|h4|h5|h6|tr|section)>/gi, "\n")
            .replace(/<br\s*\/?>/gi, "\n")
            // Remove todas as demais tags HTML
            .replace(/<[^>]+>/g, " ");
    }

    // Decodifica entidades HTML comuns
    text = text
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");

    // Remove caracteres de controle e ruídos de encoding
    text = removeControlCharacters(text, "");

    // Normaliza espaços múltiplos e quebras de linha consecutivas
    text = text
        .split("\n")
        .map(line => line.replace(/[ \t]+/g, " ").trim())
        .filter(line => line.length > 0)
        .join("\n");

    if (Number.isFinite(maxChars) && maxChars > 0 && text.length > maxChars) {
        text = text.slice(0, maxChars) + "\n[Texto da vaga truncado para síntese de requisitos]";
    }

    return text.trim();
}
