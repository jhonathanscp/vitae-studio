import { useCallback, useEffect, useRef, useState } from 'react';
import './resume-switcher.component.css';

export interface SavedResumeSummary {
  id: string;
  title: string;
  isDefault?: boolean;
}

interface ResumeSwitcherProps {
  resumes: SavedResumeSummary[];
  activeResumeId?: string | null;
  onSelectResume?: (resumeId: string) => void;
  onRemoveResume?: (resume: SavedResumeSummary) => void;
  onCreateResume?: () => void;
}

function DocumentIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

function ChevronDown({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      className={`resume-switcher-chevron ${isOpen ? 'is-open' : ''}`}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <line x1="10" y1="11" x2="10" y2="17" />
      <line x1="14" y1="11" x2="14" y2="17" />
    </svg>
  );
}

export default function ResumeSwitcher({
  resumes,
  activeResumeId,
  onSelectResume,
  onRemoveResume,
  onCreateResume,
}: ResumeSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const activeResume = resumes.find((resume) => resume.id === activeResumeId) ?? resumes[0];
  const isOnlyResume = resumes.length <= 1;

  const close = useCallback((returnFocus = false) => {
    setIsOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Fecha ao clicar fora ou pressionar Escape (mesmo padrão de BaggageMenu/Navbar)
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(true);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, close]);

  // Ao abrir, foca o currículo ativo (ou o primeiro) para navegação por teclado
  useEffect(() => {
    if (!isOpen) return;
    const options = wrapperRef.current?.querySelectorAll<HTMLElement>('[data-resume-option-id]');
    if (!options || options.length === 0) return;
    const activeIndex = resumes.findIndex((resume) => resume.id === activeResume?.id);
    options[activeIndex >= 0 ? activeIndex : 0]?.focus({ preventScroll: true });
  }, [isOpen, resumes, activeResume?.id]);

  const handlePanelKeyDown = (event: React.KeyboardEvent) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const options = Array.from(
      wrapperRef.current?.querySelectorAll<HTMLElement>('[data-resume-option-id]') ?? []
    );
    if (options.length === 0) return;
    event.preventDefault();
    const currentIndex = options.indexOf(document.activeElement as HTMLElement);
    let nextIndex = 0;
    if (event.key === 'ArrowDown') nextIndex = currentIndex >= 0 ? (currentIndex + 1) % options.length : 0;
    if (event.key === 'ArrowUp') nextIndex = currentIndex >= 0 ? (currentIndex - 1 + options.length) % options.length : options.length - 1;
    if (event.key === 'End') nextIndex = options.length - 1;
    options[nextIndex]?.focus({ preventScroll: true });
  };

  const handleSelect = (resume: SavedResumeSummary) => {
    close(true);
    if (resume.id !== activeResumeId) onSelectResume?.(resume.id);
  };

  const handleRemove = (resume: SavedResumeSummary) => {
    close(true);
    onRemoveResume?.(resume);
  };

  const handleCreate = () => {
    close(true);
    onCreateResume?.();
  };

  if (!activeResume) return null;

  return (
    <div className="resume-switcher-wrapper" ref={wrapperRef}>
      <button
        type="button"
        ref={triggerRef}
        className={`resume-switcher-trigger ${isOpen ? 'is-open' : ''}`}
        onClick={() => setIsOpen((open) => !open)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Currículo atual: ${activeResume.title}. Trocar de currículo`}
        title="Currículos salvos na sua conta"
      >
        <span className="resume-switcher-icon" aria-hidden="true">
          <DocumentIcon />
        </span>
        <span className="resume-switcher-label">{activeResume.title}</span>
        {resumes.length > 1 && (
          <span className="resume-switcher-count" title={`${resumes.length} currículos salvos`}>
            {resumes.length}
          </span>
        )}
        <ChevronDown isOpen={isOpen} />
      </button>

      {isOpen && (
        <div
          className="resume-switcher-panel"
          role="menu"
          aria-label="Meus currículos"
          onKeyDown={handlePanelKeyDown}
        >
          <div className="resume-switcher-header">
            <div className="resume-switcher-header-text">
              <span className="resume-switcher-title">Meus currículos</span>
              <span className="resume-switcher-subtitle">Alterne entre os currículos salvos na sua conta</span>
            </div>
            <span className="resume-switcher-total">
              {resumes.length} {resumes.length === 1 ? 'currículo' : 'currículos'}
            </span>
          </div>

          <div className="resume-switcher-list">
            {resumes.map((resume) => {
              const isActive = resume.id === activeResume.id;
              return (
                <div key={resume.id} className="resume-switcher-item">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={isActive}
                    data-resume-option-id={resume.id}
                    className={`resume-switcher-option ${isActive ? 'is-active' : ''}`}
                    title={resume.title}
                    onClick={() => handleSelect(resume)}
                  >
                    <span className="resume-switcher-option-icon" aria-hidden="true">
                      <DocumentIcon />
                    </span>
                    <span className="resume-switcher-option-title">{resume.title}</span>
                    {resume.isDefault && <span className="resume-switcher-default-tag">Principal</span>}
                    {isActive && (
                      <span className="resume-switcher-check" title="Currículo em edição" aria-hidden="true">
                        <CheckIcon />
                      </span>
                    )}
                  </button>
                  {onRemoveResume && (
                    <button
                      type="button"
                      className="resume-switcher-remove"
                      disabled={isOnlyResume}
                      aria-label={`Excluir currículo ${resume.title}`}
                      title={
                        isOnlyResume
                          ? 'Você precisa manter ao menos um currículo'
                          : `Excluir ${resume.title}`
                      }
                      onClick={() => handleRemove(resume)}
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {onCreateResume && (
            <div className="resume-switcher-footer">
              <button type="button" className="resume-switcher-create" onClick={handleCreate}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                Novo currículo
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
