import { useCallback, useEffect, useState } from 'react';
import Navbar from '../components/ui/navbar.component';
import CVEditor from '../features/resume-editor/components/cv-editor.component';
import CVPreview from '../features/resume-preview/components/cv-preview.component';
import Modal from '../components/ui/modal.component';
import LinkedInTailorModal from '../features/ai-tailoring/components/linkedin-tailor-modal.component';
import ResumeUploadModal from '../features/resume-import/components/resume-upload-modal.component';
import CurateJobModal from '../features/ai-tailoring/components/curate-job-modal.component';
import AtsModal from '../features/ats-check/components/ats-modal.component';
import SettingsModal from '../features/ai-settings/components/settings-modal.component';
import { useCVState } from '../features/resume-editor/hooks/cv-state.hook';
import { useSidebarResize } from '../hooks/use-sidebar-resize.hook';
import { useModalState } from '../hooks/use-modal-state.hook';
import { AppProviders } from './query-provider';
import { useSettings } from '../features/ai-settings/hooks/use-ai-settings.hook';
import { CVData, JobTarget, TargetedCuration } from '../types/cv.model';
import { AuthProvider } from '../features/auth/context/auth-provider';
import AuthScreen from '../features/auth/components/auth-screen.component';
import { useAuth } from '../features/auth/hooks/use-auth.hook';
import { useResumePersistence } from '../features/resume-editor/hooks/use-resume-persistence.hook';
import type { UserResume } from '../features/resume-editor/services/resume.service';

const ONBOARDING_DISMISSED_KEY = 'vitae_studio_onboarding_dismissed';

function AuthenticatedApp() {
  const {
    cvData,
    masterProfile,
    savedJobs,
    activeMode,
    activeJobId,
    activeJob,
    selectMasterMode,
    selectJobMode,
    addCuratedJob,
    removeCuratedJob,
    toggleItemInclusion,
    toggleTailoredText,
    setCvData,
    setSavedJobsState,
    loadSample,
    resetToEmpty,
    compactActiveCV,
    pruneActiveCVToFitA4,
    ...cvActions
  } = useCVState();

  const { sidebarWidth, isResizing, startResizing } = useSidebarResize(420);
  const { modalConfig, showAlert, showConfirm, closeModal } = useModalState();
  const [isEnrichmentModalOpen, setIsEnrichmentModalOpen] = useState(false);
  const [isResumeUploadModalOpen, setIsResumeUploadModalOpen] = useState(false);
  const [isCurateJobModalOpen, setIsCurateJobModalOpen] = useState(false);
  const [isAtsModalOpen, setIsAtsModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
  const [focusMode, setFocusMode] = useState(false);

  useEffect(() => {
    if (!focusMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFocusMode(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [focusMode]);
  const [isOnboardingMode, setIsOnboardingMode] = useState(false);

  const { settings, isConfigured, isFetched, isError, providerStatus } = useSettings();
  const { user, logout } = useAuth();

  const applyResume = useCallback(
    (resume: UserResume) => {
      setCvData(resume.data);
      setSavedJobsState(resume.savedJobs);
    },
    [setCvData, setSavedJobsState]
  );
  const persistence = useResumePersistence({ masterProfile, savedJobs, applyResume });

  const [onboardingChecked, setOnboardingChecked] = useState(false);
  if (!onboardingChecked && isFetched && !isError) {
    setOnboardingChecked(true);
    if (!isConfigured && !sessionStorage.getItem(ONBOARDING_DISMISSED_KEY)) {
      setIsOnboardingMode(true);
      setIsSettingsModalOpen(true);
    }
  }

  const handleCloseSettings = () => {
    if (isOnboardingMode) {
      sessionStorage.setItem(ONBOARDING_DISMISSED_KEY, 'true');
      setIsOnboardingMode(false);
    }
    setIsSettingsModalOpen(false);
  };

  const handleOpenSettingsManual = () => {
    setIsOnboardingMode(false);
    setIsSettingsModalOpen(true);
  };

  const handleApplyAtsTheme = () => {
    cvActions.onChangeStyle('theme', 'ats');
  };

  // OPERAÇÕES GLOBAIS (NAVBAR)
  const handleLoadSample = () => {
    showConfirm(
      "Carregar Dados de Exemplo",
      "Isso irá substituir todas as informações do Perfil Mestre pelos dados de exemplo. Deseja continuar?",
      loadSample
    );
  };

  const handleRemoveResume = (resume: { id: string; title: string }) => {
    const isActive = persistence.activeResumeId === resume.id;
    showConfirm(
      "Excluir Currículo",
      `Deseja realmente excluir "${resume.title}"?${isActive ? ' Ele está aberto agora: você será levado para outro currículo salvo.' : ''} O currículo sairá da sua conta e esta ação não poderá ser desfeita.`,
      () => void persistence.removeResume(resume.id)
    );
  };

  const handleCompactSpacing = () => {
    if (compactActiveCV() === 'prune-required') {
      showConfirm(
        'Compactar para 1 página',
        'O espaçamento já está compacto e o currículo ainda passa de 1 página. Deseja remover itens menos prioritários (habilidades excedentes, certificados, projetos e experiências mais antigas) até caber em 1 página A4? O conteúdo removido pode ser readicionado depois no editor.',
        () => pruneActiveCVToFitA4(true)
      );
    }
  };

  const handleClearAll = () => {
    showConfirm(
      "Limpar Todos os Campos",
      "Deseja realmente apagar todas as informações do seu Perfil Mestre? Essa ação não poderá ser desfeita.",
      resetToEmpty
    );
  };

  const handleExportJson = () => {
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
      JSON.stringify(cvData, null, 2)
    )}`;
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", jsonString);

    const fileName = cvData.personal.fullName
      ? `curriculo_${cvData.personal.fullName.toLowerCase().replace(/\s+/g, '_')}.json`
      : 'curriculo_dados.json';

    downloadAnchor.setAttribute("download", fileName);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportJson = (importedData: CVData) => {
    if (importedData && importedData.personal && Array.isArray(importedData.experience)) {
      setCvData({
        ...importedData,
        projects: Array.isArray(importedData.projects) ? importedData.projects : []
      });
    } else {
      showAlert(
        "Estrutura Inválida",
        "O arquivo JSON importado não possui uma estrutura de currículo compatível com esta ferramenta."
      );
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleApplyLinkedinCuration = (
    curation: TargetedCuration,
    jobInfo: { jobId: string }
  ) => {
    const roleTitle = curation.jobTitle?.trim() || `Vaga LinkedIn #${jobInfo.jobId}`;
    const newJob: JobTarget = {
      id: `job-linkedin-${Date.now()}`,
      roleTitle,
      company: curation.company || "LinkedIn",
      jobDescription: `Currículo adaptado via LinkedIn (ID: ${jobInfo.jobId})`,
      createdAt: Date.now()
    };

    // Mesmo contrato do fluxo de texto: derivação a partir do Perfil Mestre.
    addCuratedJob(newJob, curation);
    showAlert(
      "Nova Bagagem Criada com Sucesso!",
      `A nova bagagem "${roleTitle}" foi gerada a partir da vaga do LinkedIn e selecionada para edição. Sua Bagagem Mestra permaneceu 100% protegida e intacta.`
    );
  };

  return (
    <div className="app-container">
      <Navbar
        onLoadSample={handleLoadSample}
        onClear={handleClearAll}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onOpenResumeUpload={() => setIsResumeUploadModalOpen(true)}
        onPrint={handlePrint}
        onAlert={showAlert}
        onOpenEnrichment={() => setIsEnrichmentModalOpen(true)}
        onOpenAtsValidation={() => setIsAtsModalOpen(true)}
        onOpenSettings={handleOpenSettingsManual}
        isAIConfigured={isConfigured}
        activeMode={activeMode}
        savedJobs={savedJobs}
        activeJobId={activeJobId}
        onSelectMaster={selectMasterMode}
        onSelectJob={selectJobMode}
        onRemoveJob={removeCuratedJob}
        onOpenCurateJob={() => setIsCurateJobModalOpen(true)}
        userName={user?.name}
        userEmail={user?.email}
        onLogout={() => void logout()}
        savedResumes={persistence.resumes}
        activeResumeId={persistence.activeResumeId}
        onSelectResume={(id) => void persistence.switchResume(id)}
        onRemoveResume={handleRemoveResume}
        onCreateResume={() => void persistence.createNewResume()}
        saveStatus={persistence.saveStatus}
        aiStatusLabel={
          isError
            ? 'IA indisponível'
            : isConfigured
              ? providerStatus === 'unhealthy'
                ? `${settings?.provider === 'openai' ? 'OpenAI' : settings?.provider === 'openai-compatible' ? '9router' : 'Gemini'} · indisponível`
                : `${settings?.provider === 'openai' ? 'OpenAI' : settings?.provider === 'openai-compatible' ? '9router' : 'Gemini'} · ${settings?.model ?? 'Pronto'}`
              : 'Configurar IA'
        }
        aiStatusDanger={!isConfigured || isError || providerStatus === 'unhealthy'}
        aiStatusPending={isConfigured && providerStatus === 'checking'}
      />

      <div className={`dashboard-workspace mobile-${mobileView} ${focusMode ? 'preview-focus' : ''} ${isResizing ? 'is-resizing' : ''}`}>
        <div className="mobile-view-toggle" role="tablist" aria-label="Alternar entre editor e prévia">
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === 'edit'}
            className={mobileView === 'edit' ? 'active' : ''}
            onClick={() => setMobileView('edit')}
          >
            Editar Currículo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === 'preview'}
            className={mobileView === 'preview' ? 'active' : ''}
            onClick={() => setMobileView('preview')}
          >
            Prévia A4
          </button>
          <button
            type="button"
            aria-label="Imprimir ou salvar como PDF"
            title="Imprimir / PDF"
            style={{ flex: '0 0 48px' }}
            onClick={handlePrint}
          >
            ⎙
          </button>
        </div>
        <CVEditor
          data={activeMode === 'curated' && activeJob?.cv ? activeJob.cv : cvData}
          style={{ width: `${sidebarWidth}px` }}
          activeMode={activeMode}
          activeJob={activeJob}
          onToggleItemInclusion={toggleItemInclusion}
          onToggleTailoredText={toggleTailoredText}
          {...cvActions}
        />

        <div className={`resize-handle no-print ${isResizing ? 'active' : ''}`} onMouseDown={startResizing} />

        <CVPreview
          data={cvData}
          focusMode={focusMode}
          onToggleFocusMode={() => setFocusMode((v) => !v)}
          onCompactSpacing={handleCompactSpacing}
        />

      <nav className="mobile-dock no-print" aria-label="Navegação do workspace">
        <button
          type="button"
          className={mobileView === 'edit' ? 'active' : ''}
          aria-pressed={mobileView === 'edit'}
          onClick={() => setMobileView('edit')}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>
          <span>Editor</span>
        </button>
        <button
          type="button"
          className={mobileView === 'preview' ? 'active' : ''}
          aria-pressed={mobileView === 'preview'}
          onClick={() => setMobileView('preview')}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
          <span>Prévia A4</span>
        </button>
        <button
          type="button"
          onClick={() => setIsCurateJobModalOpen(true)}
        >
          <span aria-hidden="true" style={{ fontSize: '1.05rem', lineHeight: 1 }}>✦</span>
          <span>IA Tailor</span>
        </button>
        <button
          type="button"
          aria-label="Imprimir ou salvar como PDF"
          onClick={handlePrint}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></svg>
          <span>PDF</span>
        </button>
      </nav>
      </div>

      {modalConfig.isOpen && (
        <Modal
          title={modalConfig.title}
          message={modalConfig.message}
          type={modalConfig.type}
          onClose={closeModal}
          onConfirm={modalConfig.onConfirm || undefined}
        />
      )}

      {/* CURADORIA DE VAGA (1 PÁGINA A4) */}
      {isCurateJobModalOpen && (
      <CurateJobModal
        isOpen={isCurateJobModalOpen}
        onClose={() => setIsCurateJobModalOpen(false)}
        cvData={masterProfile}
        onApplyCuration={addCuratedJob}
        isAIConfigured={isConfigured}
        onOpenSettings={handleOpenSettingsManual}
        onSwitchToLinkedin={() => { setIsCurateJobModalOpen(false); setIsEnrichmentModalOpen(true); }}
      />
      )}

      {/* OTIMIZAÇÃO LINKEDIN */}
      {isEnrichmentModalOpen && (
      <LinkedInTailorModal
        isOpen={isEnrichmentModalOpen}
        onClose={() => setIsEnrichmentModalOpen(false)}
        cvData={masterProfile}
        onApplyCuration={handleApplyLinkedinCuration}
        isAIConfigured={isConfigured}
        onOpenSettings={handleOpenSettingsManual}
        onSwitchToText={() => { setIsEnrichmentModalOpen(false); setIsCurateJobModalOpen(true); }}
      />
      )}

      {/* UPLOAD & PARSING DE CURRÍCULO (PDF/TXT) */}
      {isResumeUploadModalOpen && (
      <ResumeUploadModal
        isOpen={isResumeUploadModalOpen}
        onClose={() => setIsResumeUploadModalOpen(false)}
        cvData={masterProfile}
        onApplyExtractedCV={setCvData}
        isAIConfigured={isConfigured}
        onOpenSettings={handleOpenSettingsManual}
      />
      )}

      <AtsModal
        isOpen={isAtsModalOpen}
        onClose={() => setIsAtsModalOpen(false)}
        cvData={cvData}
        onApplyAtsTheme={handleApplyAtsTheme}
        onPrint={handlePrint}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={handleCloseSettings}
        isOnboarding={isOnboardingMode}
      />
    </div>
  );
}

function AppContent() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="no-print flex h-dvh items-center justify-center gap-3 bg-brand-obsidian font-sans text-sm font-medium text-slate-300">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className="animate-spin text-violet-300">
          <path d="M21 12a9 9 0 1 1-6.2-8.56" />
        </svg>
        Carregando sua sessão…
      </div>
    );
  }
  if (!user) {
    return <AuthScreen />;
  }
  return <AuthenticatedApp />;
}

export default function App() {
  return (
    <AppProviders>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </AppProviders>
  );
}
