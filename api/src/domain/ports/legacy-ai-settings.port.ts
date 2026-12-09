import type { AppSettings } from "../ai/ai-config.types";

/**
 * Leitura da configuração global legada (arquivo `settings.json` pré-multi-tenant)
 * para importação única no registro do primeiro usuário.
 */
export interface ILegacyAiSettingsSource {
    getLegacySettings(): Promise<AppSettings | null>;
    clearLegacySettings(): Promise<void>;
}
