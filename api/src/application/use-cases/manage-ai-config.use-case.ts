import type { IAiConfigRepository } from "../../domain/ports/ai-config-repository.port";
import type { IAiProvider } from "../../domain/ports/ai-provider.port";
import {
    DEFAULT_PROVIDER_BASE_URLS,
    DEFAULT_PROVIDER_MODELS,
    type AIProviderType,
    type ResolvedAiProviderConfig
} from "../../domain/ai/ai-provider.types";
import type {
    AppSettings,
    ListModelsDTO,
    PublicSettingsDTO,
    TestConnectionDTO,
    TestConnectionResponseDTO,
    UpdateSettingsDTO
} from "../../domain/ai/ai-config.types";
import { ConfigurationError } from "../../domain/errors/configuration.error";
import { ValidationError } from "../../domain/errors/validation.error";
import type { Result } from "../../shared/result";
import { normalizeBaseUrl } from "../../domain/ai/provider-url";

interface ConfigInput {
    provider: AIProviderType;
    apiKey?: string;
    model?: string;
    baseUrl?: string;
}

/**
 * Caso de uso de configuração de IA: resolução de credenciais/modelo/baseUrl
 * (com preservação da chave salva do mesmo provedor), DTO público mascarado
 * e delegação de test/list para a Strategy do provedor.
 */
export class ManageAiConfigUseCase {
    constructor(
        private readonly repository: IAiConfigRepository,
        private readonly providerFactory: { getProvider(provider: AIProviderType): IAiProvider }
    ) {}

    getSettings(userId: string): Promise<AppSettings | null> {
        return this.repository.getSettings(userId);
    }

    isSettingsConfigured(settings: AppSettings | null): boolean {
        if (!settings) return false;
        const hasKey = Boolean(settings.apiKey?.trim());
        const hasModel = Boolean(settings.model?.trim());
        if (settings.provider === "openai-compatible") {
            return hasKey && hasModel && Boolean(settings.baseUrl?.trim());
        }
        return hasKey && hasModel;
    }

    /** Config efetiva das settings persistidas (para os casos de uso de IA). */
    async resolveCurrentConfig(userId: string): Promise<Result<ConfigurationError, ResolvedAiProviderConfig>> {
        const settings = await this.repository.getSettings(userId);
        if (!settings || !this.isSettingsConfigured(settings)) {
            return {
                err: new ConfigurationError(
                    "Nenhum provedor de IA está configurado. Acesse o botão 'Configurar IA' no topo da plataforma para informar sua API Key."
                )
            };
        }
        return { data: this.resolveConfig(settings, settings) };
    }

    private resolveConfig(input: ConfigInput, existing: AppSettings | null): ResolvedAiProviderConfig {
        const provider = input.provider;
        const isSameProvider = existing?.provider === provider;

        const apiKey =
            input.apiKey?.trim() ||
            (isSameProvider ? existing?.apiKey || "" : "");

        const model =
            input.model?.trim() ||
            (isSameProvider ? existing?.model : undefined) ||
            DEFAULT_PROVIDER_MODELS[provider];

        let baseUrl = "";
        if (provider === "openai") {
            baseUrl = input.baseUrl?.trim()
                ? normalizeBaseUrl(input.baseUrl)
                : DEFAULT_PROVIDER_BASE_URLS.openai;
        } else if (provider === "openai-compatible") {
            baseUrl = input.baseUrl?.trim()
                ? normalizeBaseUrl(input.baseUrl)
                : (isSameProvider ? existing?.baseUrl : undefined) ||
                  DEFAULT_PROVIDER_BASE_URLS["openai-compatible"];
        }

        return { provider, apiKey, model, baseUrl };
    }

    async getPublicSettings(userId: string): Promise<PublicSettingsDTO> {
        return this.toPublicDTO(await this.repository.getSettings(userId));
    }

    async updateSettings(userId: string, dto: UpdateSettingsDTO): Promise<PublicSettingsDTO> {
        if (dto.provider === "openai-compatible" && !dto.baseUrl?.trim()) {
            const existing = await this.repository.getSettings(userId);
            if (!(existing?.provider === "openai-compatible" && existing.baseUrl?.trim())) {
                throw new ValidationError("A Base URL é obrigatória para provedores compatíveis com OpenAI (ex: http://localhost:20128/v1).");
            }
        }

        const existing = await this.repository.getSettings(userId);
        const resolved = this.resolveConfig(dto, existing);

        if (!resolved.apiKey) {
            throw new ValidationError("Informe uma API Key válida para salvar a configuração deste provedor.");
        }

        const updated: AppSettings = { ...resolved, updatedAt: Date.now() };
        await this.repository.saveSettings(userId, updated);
        return this.toPublicDTO(updated);
    }

    async testConnection(userId: string, dto: TestConnectionDTO): Promise<TestConnectionResponseDTO> {
        const existing = await this.repository.getSettings(userId);
        const resolved = this.resolveConfig(dto, existing);

        if (!resolved.apiKey) {
            return { ok: false, message: "Informe uma API Key válida antes de testar a conexão.", provider: resolved.provider, model: resolved.model };
        }

        const result = await this.providerFactory.getProvider(resolved.provider).testConnection(resolved);
        return { ok: result.ok, message: result.message, provider: resolved.provider, model: resolved.model };
    }

    async listModels(userId: string, dto: ListModelsDTO): Promise<string[]> {
        const existing = await this.repository.getSettings(userId);
        const resolved = this.resolveConfig(
            { ...dto, model: DEFAULT_PROVIDER_MODELS[dto.provider] },
            existing
        );
        const result = await this.providerFactory.getProvider(resolved.provider).listModels(resolved);
        if (result.err) {
            throw new ValidationError(result.err.message);
        }
        return result.data;
    }

    private toPublicDTO(settings: AppSettings | null): PublicSettingsDTO {
        if (!settings) {
            return {
                isConfigured: false,
                provider: "gemini",
                model: DEFAULT_PROVIDER_MODELS.gemini,
                baseUrl: DEFAULT_PROVIDER_BASE_URLS["openai-compatible"],
                hasApiKey: false,
                apiKeyPreview: null,
                updatedAt: null
            };
        }

        const hasApiKey = Boolean(settings.apiKey?.trim());
        return {
            isConfigured: this.isSettingsConfigured(settings),
            provider: settings.provider,
            model: settings.model || DEFAULT_PROVIDER_MODELS[settings.provider],
            baseUrl:
                settings.baseUrl ||
                (settings.provider === "openai"
                    ? DEFAULT_PROVIDER_BASE_URLS.openai
                    : DEFAULT_PROVIDER_BASE_URLS["openai-compatible"]),
            hasApiKey,
            apiKeyPreview: hasApiKey ? this.maskApiKey(settings.apiKey) : null,
            updatedAt: settings.updatedAt
        };
    }

    private maskApiKey(apiKey: string): string {
        const trimmed = apiKey.trim();
        if (trimmed.length <= 8) return "••••••••";
        return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
    }
}
