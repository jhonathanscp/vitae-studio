import { useState, useEffect, useRef, CSSProperties } from 'react';
import HeaderPreview from './header-preview.component';
import ExperiencePreview from './experience-preview.component';
import EducationPreview from './education-preview.component';
import ProjectsPreview from './projects-preview.component';
import CertificatesPreview from './certificates-preview.component';
import SkillsLanguagesPreview from './skills-languages-preview.component';
import { CVData } from '../../../types/cv.model';
import './cv-preview.component.css';

interface CVPreviewProps {
  data: CVData;
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  onCompactSpacing?: (occupancy: number) => void;
}

const A4_SHEET_HEIGHT_PX = 1122; // 297mm a 96 DPI
const A4_MIN_FILL_HEIGHT_PX = 920; // 82% de preenchimento mínimo recomendado
const A4_SAFE_HEIGHT_PX = 1100; // 98% de altura útil (margem anti-quebra para página 2)

export default function CVPreview({ data, focusMode = false, onToggleFocusMode, onCompactSpacing }: CVPreviewProps) {
  const { personal, objective, experience, education, projects, certificates, skills, languages, style } = data;
  const containerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [sheetHeight, setSheetHeight] = useState(A4_SAFE_HEIGHT_PX);
  const [autoRelaxed, setAutoRelaxed] = useState(false);
  const [zoomOverride, setZoomOverride] = useState<number | null>(null);

  // Reseta ajuste automático sempre que o conteúdo/estilo do CV mudar
  // (ajuste de estado durante o render — padrão recomendado pelo React)
  const [prevData, setPrevData] = useState(data);
  if (data !== prevData) {
    setPrevData(data);
    setAutoRelaxed(false);
  }

  useEffect(() => {
    const updateScaleAndHeight = () => {
      if (!containerRef.current) return;
      const containerWidth = containerRef.current.clientWidth - 32;
      if (containerWidth <= 0) return;
      setScale(Math.max(0.2, Math.min(1, containerWidth / 794)));

      if (sheetRef.current) {
        const sheetEl = sheetRef.current;
        const lastChild = sheetEl.lastElementChild as HTMLElement | null;
        const contentBottom = lastChild ? lastChild.offsetTop + lastChild.offsetHeight + 45 : 0;
        const measuredHeight =
          sheetEl.scrollHeight > A4_SHEET_HEIGHT_PX + 2
            ? sheetEl.scrollHeight
            : Math.max(contentBottom, 200);

        setSheetHeight(measuredHeight);

        if (!autoRelaxed && style.spacing === 'normal' && measuredHeight < A4_MIN_FILL_HEIGHT_PX) {
          setAutoRelaxed(true);
        } else if (autoRelaxed && measuredHeight > A4_SAFE_HEIGHT_PX) {
          setAutoRelaxed(false);
        }
      }
    };

    updateScaleAndHeight();

    const observer = new ResizeObserver(updateScaleAndHeight);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    if (sheetRef.current) {
      observer.observe(sheetRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [data, autoRelaxed, style.spacing]);

  // Get font family class name
  const getFontClass = () => {
    switch (style.fontFamily) {
      case 'lora': return 'font-serif-lora';
      case 'roboto': return 'font-sans-roboto';
      case 'inter':
      default:
        return 'font-sans-inter';
    }
  };

  // Inline CSS variables derived from style settings + equilíbrio automático (< 82% A4)
  interface PreviewStyle extends CSSProperties {
    '--preview-accent'?: string;
    '--preview-spacing-multiplier'?: string;
    '--preview-line-height'?: string;
  }

  const effectiveSpacing =
    style.spacing === 'compact'
      ? 'compact'
      : style.spacing === 'relaxed' || autoRelaxed
      ? 'relaxed'
      : 'normal';

  const previewStyle: PreviewStyle = {
    '--preview-accent': style.accentColor,
    '--preview-spacing-multiplier': effectiveSpacing === 'compact' ? '0.72' : effectiveSpacing === 'relaxed' ? '1.3' : '1.0',
    '--preview-line-height': effectiveSpacing === 'compact' ? '1.33' : effectiveSpacing === 'relaxed' ? '1.48' : '1.42',
  };

  const occupancy = Math.round((sheetHeight / A4_SHEET_HEIGHT_PX) * 100);
  const fillPercent = Math.min(100, occupancy);
  const effectiveScale = zoomOverride ?? scale;
  const adjustZoom = (delta: number) => {
    const base = zoomOverride ?? scale;
    const next = Math.min(1.5, Math.max(0.3, Math.round((base + delta) * 100) / 100));
    setZoomOverride(next);
  };

  return (
    <div className="cv-preview-stage">
    <main className="cv-preview-container" ref={containerRef}>
      <div className="cv-preview-wrapper">
        <div
          className={`a4-page-indicator no-print ${occupancy > 100 ? 'is-overflow' : occupancy >= 98 ? 'is-tight' : 'is-perfect'}`}
          role="status"
          aria-label={`Ocupação da página: ${occupancy}%`}
        >
          <span className="a4-fit-bar" aria-hidden="true">
            <span className="a4-fit-fill" style={{ width: `${fillPercent}%` }} />
          </span>
          <span className="font-mono">{occupancy}% · {occupancy <= 100 ? '1 página' : 'acima de 1 página'}</span>
          {occupancy > 100 && onCompactSpacing && (
            <button
              type="button"
              className="a4-fit-action"
              onClick={() => onCompactSpacing(occupancy)}
              title="Aplicar espaçamento compacto e, se necessário, remover itens até caber em 1 página A4"
            >
              Compactar
            </button>
          )}
        </div>

        <div
          ref={sheetRef}
          className={`cv-preview-sheet ${getFontClass()} theme-${style.theme}`}
          style={{
            ...previewStyle,
            transform: `scale(${effectiveScale})`,
            transformOrigin: 'top center',
            marginBottom: `calc(1122px * (1 - ${effectiveScale}) * -1)`
          }}
          id="cv-print-area"
        >
          {/* CABEÇALHO */}
          <HeaderPreview personal={personal} />

          {/* OBJETIVO */}
          {objective && (
            <section className="cv-section" data-section="summary">
              <h2 className="cv-section-title">Objetivo Profissional</h2>
              <div className="cv-section-divider"></div>
              <div className="cv-section-content">
                <p className="cv-objective-text">{objective}</p>
              </div>
            </section>
          )}

          {/* EXPERIÊNCIA PROFISSIONAL */}
          {experience.length > 0 && <ExperiencePreview experienceList={experience} />}

          {/* FORMAÇÃO ACADÊMICA */}
          {education.length > 0 && <EducationPreview educationList={education} />}

          {/* PROJETOS PESSOAIS */}
          {projects && projects.length > 0 && <ProjectsPreview projectList={projects} />}

          {/* CERTIFICADOS */}
          {certificates.length > 0 && <CertificatesPreview certificatesList={certificates} />}

          {/* COMPETÊNCIAS & IDIOMAS */}
          {(skills.length > 0 || languages.length > 0) && (
            <SkillsLanguagesPreview skillsList={skills} languagesList={languages} />
          )}
        </div>
      </div>
    </main>

    <div className="a4-dock no-print" role="toolbar" aria-label="Controles da prévia">
      <button type="button" className="a4-dock-btn" onClick={() => adjustZoom(-0.1)} aria-label="Diminuir zoom">−</button>
      <span className="a4-dock-zoom font-mono">{Math.round(effectiveScale * 100)}%</span>
      <button type="button" className="a4-dock-btn" onClick={() => adjustZoom(0.1)} aria-label="Aumentar zoom">+</button>
      <button type="button" className="a4-dock-btn a4-dock-text" onClick={() => setZoomOverride(null)} title="Ajustar à tela">
        Ajustar
      </button>
      {onToggleFocusMode && (
        <button
          type="button"
          className={`a4-dock-btn a4-dock-text ${focusMode ? 'active' : ''}`}
          onClick={onToggleFocusMode}
          aria-pressed={focusMode}
          title={focusMode ? 'Sair do modo foco (Esc)' : 'Modo foco: esconder editor e header'}
        >
          Foco
        </button>
      )}
    </div>
    </div>
  );
}
