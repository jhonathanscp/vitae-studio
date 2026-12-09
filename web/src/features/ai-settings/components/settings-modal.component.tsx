import { useState, useEffect, useRef } from "react";
import type { AIProviderType } from "../services/settings.service";
import { useSettings } from "../hooks/use-ai-settings.hook";
import "./settings-modal.component.css";

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    isOnboarding?: boolean;
}

const DEFAULT_MODELS: Record<AIProviderType, string> = {
    gemini: "gemini-2.5-flash",
    openai: "gpt-4o-mini",
    "openai-compatible": "gpt-4o-mini"
};

const DEFAULT_BASE_URLS: Record<AIProviderType, string> = {
    gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
    openai: "https://api.openai.com/v1",
    "openai-compatible": "http://localhost:20128/v1"
};

/** Um único formato OpenAI-compatível: o provedor é derivado da Base URL informada. */
function detectProvider(baseUrl: string): AIProviderType {
    const raw = baseUrl.trim();
    if (!raw) return "openai-compatible";
    try {
        const host = new URL(raw.includes("://") ? raw : `https://${raw}`).hostname;
        if (host.includes("generativelanguage.googleapis.com")) return "gemini";
        if (host === "api.openai.com") return "openai";
    } catch {
        return "openai-compatible";
    }
    return "openai-compatible";
}

const SUGGESTED_MODELS: Record<AIProviderType, string[]> = {
    gemini: ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-2.5-flash"],
    openai: ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"],
    "openai-compatible": ["gpt-4o-mini", "gpt-4o", "claude-3-5-sonnet", "gemini-2.5-flash", "deepseek-chat"]
};

export default function SettingsModal({ isOpen, onClose, isOnboarding = false }: SettingsModalProps) {
    const {
        settings,
        saveSettings,
        isSaving,
        testConnection,
        isTesting,
        loadModels,
        isLoadingModels
    } = useSettings();

    const [apiKey, setApiKey] = useState("");
    const [model, setModel] = useState("gemini-2.5-flash");
    const [baseUrl, setBaseUrl] = useState(DEFAULT_BASE_URLS.gemini);
    const provider = detectProvider(baseUrl);
    const [availableModels, setAvailableModels] = useState<string[]>([]);
    const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; message: string } | null>(null);
    const initializedOpenRef = useRef(false);

    useEffect(() => {
        if (!isOpen) {
            initializedOpenRef.current = false;
            return;
        }

        if (settings && !initializedOpenRef.current) {
            initializedOpenRef.current = true;
            setModel(settings.model || DEFAULT_MODELS[settings.provider]);
            setBaseUrl(
                settings.provider === "gemini"
                    ? DEFAULT_BASE_URLS.gemini
                    : settings.baseUrl?.trim()
                      ? settings.baseUrl
                      : DEFAULT_BASE_URLS[settings.provider]
            );
            setApiKey("");
            setAvailableModels(SUGGESTED_MODELS[settings.provider]);
            setFeedback(null);
        }
    }, [isOpen, settings]);

    if (!isOpen) return null;

    const handleBaseUrlChange = (value: string) => {
        setBaseUrl(value);
        setAvailableModels(SUGGESTED_MODELS[detectProvider(value)]);
        setFeedback(null);
    };

    const handleFetchModels = async () => {
        setFeedback(null);
        try {
            const models = await loadModels({
                provider,
                apiKey: apiKey.trim() || undefined,
                baseUrl: provider === "gemini" ? undefined : baseUrl.trim()
            });

            if (models.length > 0) {
                setAvailableModels(models);
                if (!model.trim() || !models.includes(model.trim())) {
                    setModel(models[0]);
                }
                setFeedback({
                    type: "info",
                    message: `${models.length} modelo(s) carregado(s) do endpoint com sucesso.`
                });
            } else {
                setFeedback({
                    type: "info",
                    message: "O endpoint respondeu, mas não retornou modelos listados. Digite o nome do modelo manualmente."
                });
            }
        } catch (err: unknown) {
            setFeedback({
                type: "error",
                message: err instanceof Error ? err.message : "Erro ao consultar modelos disponíveis no provedor."
            });
        }
    };

    const handleTestConnection = async () => {
        setFeedback(null);

        if (!baseUrl.trim()) {
            setFeedback({
                type: "error",
                message: "Informe a Base URL da API (ex: https://api.openai.com/v1 ou http://localhost:20128/v1 para 9router)."
            });
            return;
        }

        try {
            const result = await testConnection({
                provider,
                apiKey: apiKey.trim() || undefined,
                model: model.trim() || DEFAULT_MODELS[provider],
                baseUrl: provider === "gemini" ? undefined : baseUrl.trim()
            });

            setFeedback({
                type: result.ok ? "success" : "error",
                message: result.message
            });
        } catch (err: unknown) {
            setFeedback({
                type: "error",
                message: err instanceof Error ? err.message : "Não foi possível testar a conexão."
            });
        }
    };

    const handleSave = async () => {
        setFeedback(null);

        if (!model.trim()) {
            setFeedback({
                type: "error",
                message: "Informe o identificador do modelo (ex: gemini-2.5-flash ou gpt-4o-mini)."
            });
            return;
        }

        if (!baseUrl.trim()) {
            setFeedback({
                type: "error",
                message: "Informe a Base URL da API (ex: https://api.openai.com/v1 ou http://localhost:20128/v1 para 9router)."
            });
            return;
        }

        const hasExistingKey = Boolean(settings?.hasApiKey && settings?.provider === provider);
        if (!apiKey.trim() && !hasExistingKey) {
            setFeedback({
                type: "error",
                message: "Informe sua API Key para ativar o provedor selecionado."
            });
            return;
        }

        try {
            await saveSettings({
                provider,
                apiKey: apiKey.trim() || undefined,
                model: model.trim(),
                baseUrl: provider === "gemini" ? undefined : baseUrl.trim()
            });

            setApiKey("");
            setFeedback({
                type: "success",
                message: "Configurações salvas com sucesso! O otimizador de currículos por IA está pronto."
            });

            setTimeout(() => {
                onClose();
            }, 700);
        } catch (err: unknown) {
            setFeedback({
                type: "error",
                message: err instanceof Error ? err.message : "Falha ao salvar as configurações."
            });
        }
    };

    const handleBackdropClick = (e: React.MouseEvent) => {
        if (isSaving || isTesting) return;
        if (e.target === e.currentTarget) {
            onClose();
        }
    };

    const isCurrentSavedProvider = Boolean(settings?.hasApiKey && settings?.provider === provider);

    return (
        <div className="modal-backdrop no-print" onClick={handleBackdropClick}>
            <div className="settings-modal-container" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
                <div className="settings-modal-header">
                    <div>
                        <div className="settings-modal-eyebrow">
                            {isOnboarding && !settings?.isConfigured ? "BEM-VINDO AO VITAE STUDIO • PRIMEIRO ACESSO" : "INTEGRAÇÃO DE INTELIGÊNCIA ARTIFICIAL"}
                        </div>
                        <h3 id="settings-modal-title" className="settings-modal-title">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <circle cx="12" cy="12" r="3"></circle>
                                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                            </svg>
                            Configurar Provedor de IA
                        </h3>
                    </div>
                    <button type="button" className="settings-modal-close-btn" onClick={onClose} aria-label="Fechar configurações">
                        &times;
                    </button>
                </div>

                <div className="settings-modal-body">
                    {isOnboarding && !settings?.isConfigured && (
                        <div className="settings-onboarding-banner">
                            <strong>Configure seu provedor de IA</strong>
                            <span>
                                Escolha um provedor abaixo (Google Gemini, OpenAI ou um gateway compatível como o <strong>9router</strong>) para habilitar a adaptação automática de currículos.
                            </span>
                        </div>
                    )}

                    <div className="settings-section-label">Provedor de IA</div>
                    <div className="settings-provider-unified">
                        <span className="provider-tile provider-tile-gateway" aria-hidden="true">✦</span>
                        <div>
                            <div className="settings-provider-unified-title">
                                OpenAI-compatível
                                <span className="settings-provider-tag highlight">Universal</span>
                            </div>
                            <span className="settings-provider-desc">
                                Um único formato para Gemini, OpenAI oficial e gateways como 9router, OpenRouter ou Groq.
                                Só mudam a Base URL, a chave e o modelo abaixo.
                            </span>
                        </div>
                    </div>

                    <div className="form-group">
                            <label htmlFor="settings-base-url">Base URL da API</label>
                            <input
                                id="settings-base-url"
                                type="url"
                                className="settings-mono-input"
                                placeholder="http://localhost:20128/v1"
                                value={baseUrl}
                                onChange={(e) => handleBaseUrlChange(e.target.value)}
                            />
                            <span className="settings-field-hint">
                                Gemini: <code>generativelanguage.googleapis.com/v1beta/openai</code> · OpenAI: <code>api.openai.com/v1</code> · 9router local: <code>http://localhost:20128/v1</code>
                            </span>
                    </div>

                    <div className="form-group">
                        <div className="settings-label-row">
                            <label htmlFor="settings-api-key">
                                API Key {provider === "openai-compatible" ? "(Chave do 9router / Gateway)" : ""}
                            </label>
                            {isCurrentSavedProvider && settings?.apiKeyPreview && (
                                <span className="settings-saved-key-badge" title="Já existe uma chave salva para este provedor">
                                    Salva: {settings.apiKeyPreview}
                                </span>
                            )}
                        </div>
                        <input
                            id="settings-api-key"
                            type="password"
                            className="settings-mono-input"
                            placeholder={
                                isCurrentSavedProvider && settings?.apiKeyPreview
                                    ? `Deixe em branco para manter (${settings.apiKeyPreview}) ou insira nova chave...`
                                    : provider === "gemini"
                                    ? "AIzaSy..."
                                    : "sk-..."
                            }
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            autoComplete="off"
                        />
                    </div>

                    <div className="form-group">
                        <div className="settings-label-row">
                            <label htmlFor="settings-model-input">Modelo de IA</label>
                            <button
                                type="button"
                                className="settings-fetch-models-btn"
                                onClick={handleFetchModels}
                                disabled={isLoadingModels}
                                title="Consultar a API do provedor para listar os modelos disponíveis"
                            >
                                {isLoadingModels ? "Consultando modelos..." : "↻ Carregar Modelos da API"}
                            </button>
                        </div>
                        <div className="settings-model-input-group">
                            <input
                                id="settings-model-input"
                                type="text"
                                list="settings-models-datalist"
                                className="settings-mono-input"
                                placeholder={DEFAULT_MODELS[provider]}
                                value={model}
                                onChange={(e) => setModel(e.target.value)}
                            />
                            <datalist id="settings-models-datalist">
                                {availableModels.map((m) => (
                                    <option key={m} value={m} />
                                ))}
                            </datalist>
                        </div>
                        {availableModels.length > 0 && (
                            <div className="settings-model-chips">
                                {availableModels.map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        className={`settings-model-chip ${model === m ? "selected" : ""}`}
                                        onClick={() => setModel(m)}
                                    >
                                        {m}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {feedback && (
                        <div className={`settings-feedback-card ${feedback.type}`}>
                            <span>{feedback.message}</span>
                        </div>
                    )}
                </div>

                <div className="settings-modal-footer">
                    <div className="settings-footer-left">
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={handleTestConnection}
                            disabled={isTesting || isSaving}
                        >
                            {isTesting ? "Testando..." : "Testar Conexão"}
                        </button>
                    </div>
                    <div className="settings-footer-right">
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={onClose}
                            disabled={isSaving}
                        >
                            {isOnboarding && !settings?.isConfigured ? "Configurar depois" : "Cancelar"}
                        </button>
                        <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleSave}
                            disabled={isSaving || isTesting}
                        >
                            {isSaving ? "Salvando..." : "Salvar Configurações"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
