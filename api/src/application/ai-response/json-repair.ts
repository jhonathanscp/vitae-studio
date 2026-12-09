import { AiInvalidResponseError } from "../../domain/errors/ai-provider.error";
import { logger } from "../../shared/logger";

export function stripTechQuotes(text: string): string {
    if (!text) return "";
    return text
        .replace(/`([^`]+)`/g, "$1")
        .replace(/(^|[\s,(])'([A-Za-z0-9][A-Za-z0-9.+#/ -]{0,25})'(?=[.,;:)\s]|$)/g, "$1$2");
}

export function stripBulletPrefixes(desc: string): string {
    if (!desc) return "";
    return desc.replace(
        /^([•\-*]\s*)(?!(?:Desenvolvi|Implementei|Estruturei|Automatizei|Otimizei|Liderei|Criei|Arquitetei|Construí|Modelei|Integrei|Reduzi|Gerenciei|Refatorei|Atuei|Conduzi|Diagnostiquei|Prestei|Solucionei|Documentei|Registrei|Apoiei|Coordenei|Monitorei|Administrei|Analisei|Propus)\b)[A-ZÀ-Ú][A-Za-zÀ-Ú0-9\s/-]{2,28}:\s+(?=[A-ZÀ-Ú])/gm,
        "$1"
    );
}

function findLastBalancedJsonObject(text: string): unknown | undefined {
    const spans: [number, number][] = [];
    let inString = false;
    let isEscaped = false;
    let depth = 0;
    let startIdx = -1;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];

        if (inString) {
            if (isEscaped) {
                isEscaped = false;
            } else if (char === "\\") {
                isEscaped = true;
            } else if (char === "\"") {
                inString = false;
            }
            continue;
        }

        if (char === "\"") {
            inString = true;
        } else if (char === "{") {
            if (depth === 0) {
                startIdx = i;
            }
            depth++;
        } else if (char === "}") {
            if (depth > 0) {
                depth--;
                if (depth === 0 && startIdx !== -1) {
                    spans.push([startIdx, i + 1]);
                    startIdx = -1;
                }
            }
        }
    }

    for (let i = spans.length - 1; i >= 0; i--) {
        const [start, end] = spans[i];
        const candidate = text.slice(start, end);
        for (const attempt of [candidate, candidate.replace(/,\s*([}\]])/g, "$1")]) {
            try {
                const parsed = JSON.parse(attempt);
                if (parsed !== null && typeof parsed === "object") {
                    return parsed;
                }
            } catch {
                // Continue trying earlier balanced JSON candidates
            }
        }
    }

    return undefined;
}

export function extractJsonFromText(
    rawText: string,
    options?: { rejectTruncated?: boolean }
): unknown {
    if (typeof rawText !== "string") {
        return rawText;
    }

    let cleaned = rawText
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .trim();

    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
        cleaned = fenceMatch[1].trim();
    } else {
        const firstBrace = cleaned.indexOf("{");
        const lastBrace = cleaned.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
            cleaned = cleaned.slice(firstBrace, lastBrace + 1);
        } else if (firstBrace !== -1) {
            cleaned = cleaned.slice(firstBrace);
        }
    }

    // 1. Direct parse attempt
    try {
        return JSON.parse(cleaned);
    } catch {
        // Continue to resilient repairs
    }

    // 2. Remove trailing commas before closing braces/brackets
    const noTrailingCommas = cleaned.replace(/,\s*([}\]])/g, "$1");
    try {
        return JSON.parse(noTrailingCommas);
    } catch {
        // Continue to balanced object scan & character-stream repair
    }

    const lastBalanced = findLastBalancedJsonObject(cleaned);
    if (lastBalanced !== undefined) {
        return lastBalanced;
    }

    if (!noTrailingCommas.includes("{") && !noTrailingCommas.includes("[")) {
        logger.warn(
            { original: rawText.slice(0, 300) },
            "[extractJsonFromText] No JSON braces/brackets found in model response"
        );
        throw new AiInvalidResponseError(
            "A IA retornou uma resposta em texto sem objeto JSON válido. Tente novamente ou selecione o modelo 'deepseek-chat'."
        );
    }

    // 3. Resilient repair of unescaped quotes, unescaped newlines/tabs, and truncation
    let repaired = "";
    let inString = false;
    let isEscaped = false;
    const stack: string[] = [];

    const isFollowedByValidToken = (str: string, quoteIndex: number): boolean => {
        let idx = quoteIndex + 1;
        while (idx < str.length && /\s/.test(str[idx])) idx++;
        if (idx >= str.length) return true; // End of input

        const nextChar = str[idx];
        if (nextChar === ":" || nextChar === "}" || nextChar === "]") return true;

        if (nextChar === ",") {
            let afterComma = idx + 1;
            while (afterComma < str.length && /\s/.test(str[afterComma])) afterComma++;
            if (afterComma >= str.length) return true;

            const c = str[afterComma];
            if (c === "}" || c === "]") return true;

            const currentContext = stack[stack.length - 1];
            if (currentContext === "{") {
                if (c !== "\"") return false;
                let kIdx = afterComma + 1;
                while (kIdx < str.length) {
                    if (str[kIdx] === "\\") { kIdx += 2; continue; }
                    if (str[kIdx] === "\"") break;
                    kIdx++;
                }
                if (kIdx >= str.length) return false;
                kIdx++;
                while (kIdx < str.length && /\s/.test(str[kIdx])) kIdx++;
                return str[kIdx] === ":";
            }

            if (currentContext === "[") {
                return c === "\"" || c === "{" || c === "[" || /[0-9tfn-]/.test(c);
            }

            return true;
        }

        return false;
    };

    for (let i = 0; i < noTrailingCommas.length; i++) {
        const char = noTrailingCommas[i];

        if (!inString) {
            if (char === "{" || char === "[") {
                stack.push(char);
                repaired += char;
            } else if (char === "}") {
                if (stack[stack.length - 1] === "{") stack.pop();
                repaired += char;
            } else if (char === "]") {
                if (stack[stack.length - 1] === "[") stack.pop();
                repaired += char;
            } else if (char === "\"") {
                inString = true;
                repaired += char;
            } else {
                repaired += char;
            }
        } else {
            if (isEscaped) {
                repaired += char;
                isEscaped = false;
            } else if (char === "\\") {
                repaired += char;
                isEscaped = true;
            } else if (char === "\n") {
                repaired += "\\n";
            } else if (char === "\r") {
                repaired += "\\r";
            } else if (char === "\t") {
                repaired += "\\t";
            } else if (char === "\"") {
                if (isFollowedByValidToken(noTrailingCommas, i)) {
                    inString = false;
                    repaired += char;
                } else {
                    repaired += "\\\"";
                }
            } else {
                repaired += char;
            }
        }
    }

    const wasTruncated = inString || stack.length > 0;
    if (options?.rejectTruncated && wasTruncated) {
        logger.warn(
            { tail: noTrailingCommas.slice(-160), openStack: stack },
            "[extractJsonFromText] JSON truncated mid-stream; rejecting partial payload"
        );
        throw new AiInvalidResponseError(
            "A resposta da IA veio truncada antes de completar o JSON. Tente novamente ou use o modelo 'deepseek-chat'."
        );
    }

    if (inString) {
        repaired += "\"";
    }

    while (stack.length > 0) {
        const open = stack.pop();
        if (open === "{") repaired += "}";
        else if (open === "[") repaired += "]";
    }

    repaired = repaired.replace(/,\s*([}\]])/g, "$1");

    try {
        return JSON.parse(repaired);
    } catch (parseError) {
        const parseMessage = parseError instanceof Error ? parseError.message : String(parseError ?? "");
        logger.warn(
            { original: rawText.slice(0, 300), repaired: repaired.slice(0, 300), error: parseMessage },
            "[extractJsonFromText] Failed to parse JSON even after resilient repairs"
        );
        throw new AiInvalidResponseError(
            `Falha ao interpretar JSON retornado pela IA: ${parseMessage || "JSON inválido"}`
        );
    }
}
