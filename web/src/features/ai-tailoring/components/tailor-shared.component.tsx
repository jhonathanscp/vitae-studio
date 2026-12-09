import "./tailor-shared.component.css";

interface TailorSourceTabsProps {
    active: "text" | "linkedin";
    disabled?: boolean;
    onSwitchToText?: () => void;
    onSwitchToLinkedin?: () => void;
}

/** Abas unificadas da origem da vaga nos dois modais de tailoring. */
export function TailorSourceTabs({
    active,
    disabled = false,
    onSwitchToText,
    onSwitchToLinkedin
}: TailorSourceTabsProps) {
    return (
        <div className="tailor-tabs" role="tablist" aria-label="Origem da descrição da vaga">
            <button
                type="button"
                role="tab"
                aria-selected={active === "text"}
                className={`tailor-tab ${active === "text" ? "active" : ""}`}
                disabled={disabled}
                onClick={onSwitchToText}
            >
                Colar texto da vaga
            </button>
            <button
                type="button"
                role="tab"
                aria-selected={active === "linkedin"}
                className={`tailor-tab ${active === "linkedin" ? "active" : ""}`}
                disabled={disabled}
                onClick={onSwitchToLinkedin}
            >
                Link do LinkedIn
            </button>
        </div>
    );
}

interface TailorStepsProps {
    labels: string[];
    /** Índice da etapa ativa; `labels.length` quando concluído. */
    current: number;
}

/** Stepper discreto das etapas do job assíncrono de tailoring. */
export function TailorSteps({ labels, current }: TailorStepsProps) {
    return (
        <ol className="tailor-steps" aria-label="Etapas da otimização">
            {labels.map((label, index) => {
                const state = index < current ? "done" : index === current ? "active" : "todo";
                return (
                    <li key={label} className={`tailor-step ${state}`}>
                        <span className="tailor-step-dot" aria-hidden="true">
                            {state === "done" ? "✓" : index + 1}
                        </span>
                        <span className="tailor-step-label">{label}</span>
                    </li>
                );
            })}
        </ol>
    );
}
