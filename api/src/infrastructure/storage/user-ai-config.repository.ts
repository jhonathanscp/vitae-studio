import { eq } from "drizzle-orm";
import type { AppDatabase } from "../database/client";
import { userAiConfigs } from "../database/schema";
import type { IAiConfigRepository } from "../../domain/ports/ai-config-repository.port";
import type { ICryptoService } from "../../domain/ports/security.port";
import {
    DEFAULT_PROVIDER_MODELS,
    type AIProviderType
} from "../../domain/ai/ai-provider.types";
import type { AppSettings } from "../../domain/ai/ai-config.types";

/** Configuração de IA por usuário, com a chave criptografada (AES-256-GCM) no PostgreSQL. */
export class DrizzleUserAiConfigRepository implements IAiConfigRepository {
    constructor(
        private readonly db: AppDatabase,
        private readonly crypto: ICryptoService
    ) {}

    async getSettings(userId: string): Promise<AppSettings | null> {
        const [row] = await this.db
            .select()
            .from(userAiConfigs)
            .where(eq(userAiConfigs.userId, userId))
            .limit(1);
        if (!row) return null;

        const provider = row.provider as AIProviderType;
        return {
            provider,
            apiKey: this.crypto.decrypt({
                ciphertext: row.encryptedApiKey,
                iv: row.iv,
                authTag: row.authTag
            }),
            model: row.defaultModel ?? DEFAULT_PROVIDER_MODELS[provider],
            baseUrl: row.baseUrl ?? "",
            updatedAt: row.updatedAt.getTime()
        };
    }

    async saveSettings(userId: string, settings: AppSettings): Promise<void> {
        const encrypted = this.crypto.encrypt(settings.apiKey);
        const values = {
            userId,
            provider: settings.provider,
            encryptedApiKey: encrypted.ciphertext,
            iv: encrypted.iv,
            authTag: encrypted.authTag,
            baseUrl: settings.baseUrl?.trim() ? settings.baseUrl.trim() : null,
            defaultModel: settings.model?.trim() ? settings.model.trim() : null
        };

        await this.db
            .insert(userAiConfigs)
            .values(values)
            .onConflictDoUpdate({
                target: userAiConfigs.userId,
                set: { ...values, updatedAt: new Date() }
            });
    }

    async clearSettings(userId: string): Promise<void> {
        await this.db.delete(userAiConfigs).where(eq(userAiConfigs.userId, userId));
    }
}
