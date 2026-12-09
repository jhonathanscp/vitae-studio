import type { AppSettings } from "../ai/ai-config.types";

/**
 * Configuração de IA **por usuário**, persistida criptografada no PostgreSQL.
 * A implementação devolve a chave já descriptografada (AppSettings em claro)
 * apenas dentro do backend; a API pública nunca expõe o segredo.
 */
export interface IAiConfigRepository {
    getSettings(userId: string): Promise<AppSettings | null>;
    saveSettings(userId: string, settings: AppSettings): Promise<void>;
    clearSettings(userId: string): Promise<void>;
}
