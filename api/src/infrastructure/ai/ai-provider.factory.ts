import type { IAiProvider } from "../../domain/ports/ai-provider.port";
import type { AIProviderType } from "../../domain/ai/ai-provider.types";
import { GeminiProvider } from "./gemini.provider";
import { OpenAiCompatibleProvider } from "./openai-compatible.provider";

/** Factory de Strategy: resolve o adapter pelo tipo de provedor configurado. */
export class AiProviderFactory {
    private readonly cache = new Map<AIProviderType, IAiProvider>();

    getProvider(provider: AIProviderType): IAiProvider {
        const cached = this.cache.get(provider);
        if (cached) return cached;

        const created: IAiProvider =
            provider === "gemini"
                ? new GeminiProvider()
                : new OpenAiCompatibleProvider(provider);
        this.cache.set(provider, created);
        return created;
    }
}
