import fs from "node:fs/promises";
import path from "node:path";
import type { ILegacyAiSettingsSource } from "../../domain/ports/legacy-ai-settings.port";
import type { AppSettings } from "../../domain/ai/ai-config.types";
import { logger } from "../../shared/logger";

const PROVIDERS = new Set(["gemini", "openai", "openai-compatible"]);

/**
 * Fonte legada pré-multi-tenant: lê `RESOURCES_DIR/settings.json` uma única vez
 * para importação ao primeiro usuário; após importar, remove o arquivo.
 */
export class LegacySettingsFileSource implements ILegacyAiSettingsSource {
    private readonly filePath: string;

    constructor(resourcesDir: string) {
        this.filePath = path.resolve(resourcesDir, "settings.json");
    }

    async getLegacySettings(): Promise<AppSettings | null> {
        try {
            const raw = await fs.readFile(this.filePath, "utf-8");
            const parsed = JSON.parse(raw) as AppSettings;
            if (!parsed || !PROVIDERS.has(parsed.provider) || !parsed.apiKey?.trim()) {
                return null;
            }
            return parsed;
        } catch {
            return null;
        }
    }

    async clearLegacySettings(): Promise<void> {
        try {
            await fs.unlink(this.filePath);
            logger.info("Configuração legada de IA importada e removida do arquivo local.");
        } catch {
            // arquivo já inexistente — nada a limpar
        }
    }
}
