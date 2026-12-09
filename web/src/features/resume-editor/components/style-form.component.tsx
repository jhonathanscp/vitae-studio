import { StyleConfig } from '../../../types/cv.model';

interface StyleFormProps {
  styleData: StyleConfig;
  onChangeStyle: (field: keyof StyleConfig, value: string) => void;
}

const PRESET_COLORS = [
  { name: 'Roxo (Padrão)', value: '#7c3aed' },
  { name: 'Azul Real', value: '#1d4ed8' },
  { name: 'Verde Esmeralda', value: '#059669' },
  { name: 'Crimson', value: '#dc2626' },
  { name: 'Cinza Escuro', value: '#374151' },
  { name: 'Indigo', value: '#4f46e5' }
];

const SPACING_OPTIONS: { value: string; label: string }[] = [
  { value: 'compact', label: 'Compacto' },
  { value: 'normal', label: 'Normal' },
  { value: 'relaxed', label: 'Espaçoso' }
];

const FONT_PREVIEW_FAMILY: Record<string, string> = {
  inter: "'Inter', system-ui, sans-serif",
  lora: "'Lora', Georgia, serif",
  roboto: "'Roboto', sans-serif"
};

export default function StyleForm({ styleData, onChangeStyle }: StyleFormProps) {
  return (
    <>
      <div className="form-group">
        <label htmlFor="style-theme">Layout / Tema</label>
        <select
          id="style-theme"
          value={styleData.theme}
          onChange={(e) => onChangeStyle('theme', e.target.value)}
        >
          <option value="modern">Moderno (Centralizado)</option>
          <option value="classic">Clássico (Tradicional)</option>
          <option value="minimalist">Minimalista (Compacto)</option>
          <option value="ats">Padrão ATS (Coluna Única Otimizada)</option>
        </select>
        {styleData.theme === 'ats' && (
          <span className="style-ats-hint">
            ✓ Layout 100% linear de alta precisão para robôs de triagem
          </span>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="style-font">Fonte</label>
        <select
          id="style-font"
          value={styleData.fontFamily}
          onChange={(e) => onChangeStyle('fontFamily', e.target.value)}
        >
          <option value="inter">Inter (Sem-Serif)</option>
          <option value="lora">Lora (Serif Clássica)</option>
          <option value="roboto">Roboto (Corporativa)</option>
        </select>
        <span
          className="style-font-preview"
          style={{ fontFamily: FONT_PREVIEW_FAMILY[styleData.fontFamily] ?? FONT_PREVIEW_FAMILY.inter }}
          aria-hidden="true"
        >
          Aa <span className="style-font-preview-name">Seu nome aqui</span>
        </span>
      </div>

      <div className="form-group">
        <label>Espaçamento (Densidade)</label>
        <div className="style-spacing-segmented" role="radiogroup" aria-label="Espaçamento">
          {SPACING_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={styleData.spacing === option.value}
              className={`style-spacing-option ${styleData.spacing === option.value ? 'active' : ''}`}
              onClick={() => onChangeStyle('spacing', option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="form-group">
        <label>Cor de Destaque</label>
        <div className="color-picker-grid">
          {PRESET_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`color-dot ${styleData.accentColor === c.value ? 'active' : ''}`}
              style={{ backgroundColor: c.value }}
              onClick={() => onChangeStyle('accentColor', c.value)}
              title={c.name}
              aria-label={c.name}
            />
          ))}
          <span className="color-custom-wrap" title="Cor personalizada">
            <input
              type="color"
              className="color-custom-picker"
              value={styleData.accentColor}
              onChange={(e) => onChangeStyle('accentColor', e.target.value)}
              aria-label="Cor personalizada"
            />
          </span>
        </div>
      </div>
    </>
  );
}
