import { useEffect, useRef, useState, ChangeEvent } from 'react';
import { CVData, CuratedJobResume, ViewMode } from '../../types/cv.model';
import BaggageMenu from './baggage-menu/baggage-menu.component';
import ResumeSwitcher from './resume-switcher/resume-switcher.component';
import './navbar.component.css';

interface NavbarProps {
  onLoadSample: () => void;
  onClear: () => void;
  onExportJson: () => void;
  onImportJson: (data: CVData) => void;
  onOpenResumeUpload: () => void;
  onPrint: () => void;
  onAlert: (title: string, message: string) => void;
  onOpenEnrichment: () => void;
  onOpenAtsValidation: () => void;
  onOpenSettings: () => void;
  isAIConfigured?: boolean;

  // New Curation Context props
  activeMode: ViewMode;
  savedJobs: CuratedJobResume[];
  activeJobId: string | null;
  onSelectMaster: () => void;
  onSelectJob: (jobId: string) => void;
  onRemoveJob: (jobId: string) => void;
  onOpenCurateJob: () => void;

  // Auth + persistência na nuvem
  userName?: string;
  userEmail?: string;
  onLogout?: () => void;
  savedResumes?: { id: string; title: string; isDefault?: boolean }[];
  activeResumeId?: string | null;
  onSelectResume?: (resumeId: string) => void;
  onRemoveResume?: (resume: { id: string; title: string }) => void;
  onCreateResume?: () => void;
  saveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  aiStatusLabel?: string;
  /** Pill de IA em estado de alerta (não configurado, settings indisponíveis ou provedor não responde). */
  aiStatusDanger?: boolean;
  /** Sondagem do provedor ainda em andamento: dot âmbar em vez de verde. */
  aiStatusPending?: boolean;
}

function ChevronDown() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, display: 'block' }}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export default function Navbar({
  onLoadSample,
  onClear,
  onExportJson,
  onImportJson,
  onOpenResumeUpload,
  onPrint,
  onAlert,
  onOpenEnrichment,
  onOpenAtsValidation,
  onOpenSettings,
  isAIConfigured = false,
  activeMode,
  savedJobs,
  activeJobId,
  onSelectMaster,
  onSelectJob,
  onRemoveJob,
  onOpenCurateJob,
  userName,
  userEmail,
  onLogout,
  savedResumes,
  activeResumeId,
  onSelectResume,
  onRemoveResume,
  onCreateResume,
  saveStatus,
  aiStatusLabel,
  aiStatusDanger = false,
  aiStatusPending = false
}: NavbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openMenu, setOpenMenu] = useState<'actions' | 'user' | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest('.navbar-menu-wrap')) {
        setOpenMenu(null);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  const closeMenus = () => setOpenMenu(null);
  const userInitials = userName
    ? userName.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')
    : '?';

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const result = e.target?.result;
        if (typeof result === 'string') {
          const data = JSON.parse(result) as CVData;
          onImportJson(data);
        }
        event.target.value = '';
      } catch {
        onAlert(
          "Erro na Importação",
          "Não foi possível ler o arquivo JSON. Certifique-se de que é um arquivo válido gerado por esta ferramenta."
        );
      }
    };
    reader.readAsText(file);
  };

  return (
    <nav className="navbar no-print">
      <div className="navbar-brand">
        <svg className="navbar-logo-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="16" y1="13" x2="8" y2="13"></line>
          <line x1="16" y1="17" x2="8" y2="17"></line>
          <polyline points="10 9 9 9 8 9"></polyline>
        </svg>
        <span className="navbar-title">Vitae <span className="badge">Studio</span></span>
      </div>

      <div className="navbar-breadcrumb">
        <span className="navbar-breadcrumb-prefix" aria-hidden="true">Workspace</span>
        <span className="navbar-breadcrumb-sep" aria-hidden="true">/</span>
        <BaggageMenu
          activeMode={activeMode}
          savedJobs={savedJobs}
          activeJobId={activeJobId}
          onSelectMaster={onSelectMaster}
          onSelectJob={onSelectJob}
          onRemoveJob={onRemoveJob}
          onOpenCurateJob={onOpenCurateJob}
          onOpenLinkedinEnrichment={onOpenEnrichment}
        />
        {savedResumes && savedResumes.length > 0 && (
          <ResumeSwitcher
            resumes={savedResumes}
            activeResumeId={activeResumeId}
            onSelectResume={onSelectResume}
            onRemoveResume={onRemoveResume}
            onCreateResume={onCreateResume}
          />
        )}
        {saveStatus && saveStatus !== 'idle' && (
          <span className={`navbar-save-status save-${saveStatus}`}>
            {saveStatus === 'saving' ? 'Salvando…' : saveStatus === 'saved' ? 'Salvo' : 'Erro ao salvar'}
          </span>
        )}
      </div>

      <div className="navbar-center">
        <button
          type="button"
          className={`ai-pill ${aiStatusDanger ? 'is-unconfigured' : ''}`}
          onClick={onOpenSettings}
          title={
            aiStatusDanger
              ? 'Nenhum provedor de IA funcionando — clique para configurar'
              : aiStatusPending
                ? 'Verificando o provedor de IA… — clique para configurar'
                : 'Provedor de IA configurado e respondendo — clique para alterar'
          }
        >
          <span className={`ai-status-dot ${aiStatusDanger ? 'danger' : aiStatusPending ? 'pending' : 'configured'}`} />
          <span className="ai-pill-label">{aiStatusLabel ?? (isAIConfigured ? 'Provedor configurado' : 'Configurar IA')}</span>
        </button>
        <button
          type="button"
          className="btn btn-primary navbar-optimize-btn"
          onClick={onOpenCurateJob}
          title="Otimizar currículo para uma vaga (texto ou LinkedIn)"
        >
          <span aria-hidden="true">✦</span> Otimizar com IA
        </button>
      </div>

      <div className="navbar-right">
        <div className="navbar-menu-wrap">
          <button
            type="button"
            className="btn btn-secondary navbar-menu-trigger"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'actions'}
            onClick={() => setOpenMenu(openMenu === 'actions' ? null : 'actions')}
          >
            Mais ações <ChevronDown />
          </button>
          {openMenu === 'actions' && (
            <div className="navbar-menu-panel" role="menu">
              <button type="button" role="menuitem" className="navbar-menu-item" onClick={() => { closeMenus(); onOpenAtsValidation(); }}>
                Validar ATS
              </button>
              <button type="button" role="menuitem" className="navbar-menu-item" onClick={() => { closeMenus(); onOpenResumeUpload(); }}>
                Importar PDF/TXT
              </button>
              <button type="button" role="menuitem" className="navbar-menu-item" onClick={() => { closeMenus(); onOpenSettings(); }}>
                Configurar IA
              </button>
              <div className="navbar-menu-sep" role="separator" />
              <button type="button" role="menuitem" className="navbar-menu-item" onClick={() => { closeMenus(); fileInputRef.current?.click(); }}>
                Importar JSON
              </button>
              <button type="button" role="menuitem" className="navbar-menu-item" onClick={() => { closeMenus(); onExportJson(); }}>
                Exportar JSON
              </button>
              <button type="button" role="menuitem" className="navbar-menu-item" onClick={() => { closeMenus(); onLoadSample(); }}>
                Carregar exemplo
              </button>
              <div className="navbar-menu-sep" role="separator" />
              <button type="button" role="menuitem" className="navbar-menu-item is-danger" onClick={() => { closeMenus(); onClear(); }}>
                Limpar currículo
              </button>
            </div>
          )}
        </div>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept=".json"
          style={{ display: 'none' }}
        />

        {onCreateResume && (
          <button type="button" className="btn btn-secondary navbar-new-btn" onClick={onCreateResume} title="Criar novo currículo">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0, display: 'block' }}>
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Novo CV
          </button>
        )}

        {(userName || onLogout) && (
          <div className="navbar-menu-wrap">
            <button
              type="button"
              className="navbar-avatar-btn"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'user'}
              aria-label={userName ? `Conta de ${userName}` : 'Conta'}
              onClick={() => setOpenMenu(openMenu === 'user' ? null : 'user')}
            >
              <span className="navbar-avatar" aria-hidden="true">{userInitials}</span>
              {userName && <span className="navbar-username">{userName}</span>}
              <ChevronDown />
            </button>
            {openMenu === 'user' && (
              <div className="navbar-menu-panel" role="menu">
                {userName && (
                  <div className="navbar-menu-head">
                    <span className="navbar-menu-name">{userName}</span>
                    {userEmail && <span className="navbar-menu-email">{userEmail}</span>}
                  </div>
                )}
                {onCreateResume && (
                  <button type="button" role="menuitem" className="navbar-menu-item" onClick={() => { closeMenus(); onCreateResume(); }}>
                    Novo currículo
                  </button>
                )}
                {onLogout && (
                  <button type="button" role="menuitem" className="navbar-menu-item is-danger" onClick={() => { closeMenus(); onLogout(); }}>
                    Sair da conta
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary navbar-print-btn bg-gradient-to-r from-brand to-brand-hover"
          onClick={onPrint}
          title="Imprimir ou Salvar currículo como PDF de 1 página"
          aria-label="Salvar ou imprimir PDF"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 6 2 18 2 18 9"></polyline>
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path>
            <rect x="6" y="14" width="12" height="8"></rect>
          </svg>
          <span className="navbar-print-label">Exportar PDF</span>
        </button>
      </div>
    </nav>
  );
}
