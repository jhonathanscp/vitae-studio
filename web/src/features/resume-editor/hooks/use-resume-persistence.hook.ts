import { useCallback, useEffect, useRef, useState } from "react";
import type { CVData, CuratedJobResume } from "../../../types/cv.model";
import {
    createResume,
    deleteResume,
    getResume,
    listResumes,
    updateResume,
    type UserResume
} from "../services/resume.service";
import { emptyCVData } from "./cv-state.hook";

export type ResumeSaveStatus = "idle" | "saving" | "saved" | "error";

const LOCAL_MASTER_KEY = "vitae_master_profile";
const LOCAL_LEGACY_KEY = "cv_builder_data";
const LOCAL_JOBS_KEY = "vitae_curated_jobs";
const SAVE_DEBOUNCE_MS = 1000;

interface PersistenceParams {
    masterProfile: CVData;
    savedJobs: CuratedJobResume[];
    applyResume: (resume: UserResume) => void;
}

function deriveTitle(data: CVData): string {
    return data.personal.fullName.trim() || data.personal.title.trim() || "Currículo sem título";
}

function isEmptyResumeData(data: CVData): boolean {
    const p = data.personal;
    return (
        !p.fullName.trim() && !p.title.trim() && !p.email.trim() && !p.phone.trim() &&
        !p.location.trim() && !p.linkedin.trim() && !p.github.trim() &&
        !data.objective.trim() &&
        data.experience.length === 0 && data.education.length === 0 &&
        data.projects.length === 0 && data.certificates.length === 0 &&
        data.skills.length === 0 && data.languages.length === 0
    );
}

function readLocalDraft(): { data: CVData; savedJobs: CuratedJobResume[] } | null {
    try {
        const raw = localStorage.getItem(LOCAL_MASTER_KEY) || localStorage.getItem(LOCAL_LEGACY_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CVData;
        if (!parsed || typeof parsed !== "object" || !parsed.personal || !Array.isArray(parsed.experience)) {
            return null;
        }
        const data: CVData = {
            ...parsed,
            projects: Array.isArray(parsed.projects) ? parsed.projects : []
        };
        if (isEmptyResumeData(data)) return null;

        let savedJobs: CuratedJobResume[] = [];
        const rawJobs = localStorage.getItem(LOCAL_JOBS_KEY);
        if (rawJobs) {
            const parsedJobs = JSON.parse(rawJobs) as unknown;
            if (Array.isArray(parsedJobs)) savedJobs = parsedJobs as CuratedJobResume[];
        }
        return { data, savedJobs };
    } catch {
        return null;
    }
}

function clearLocalDraft(): void {
    localStorage.removeItem(LOCAL_MASTER_KEY);
    localStorage.removeItem(LOCAL_LEGACY_KEY);
    localStorage.removeItem(LOCAL_JOBS_KEY);
}

/**
 * Sincroniza o Perfil Mestre + bagagens com o PostgreSQL:
 * carrega o currículo padrão, importa rascunho local pré-login quando o
 * servidor ainda está vazio e salva com debounce de 1s a cada alteração.
 */
export function useResumePersistence({ masterProfile, savedJobs, applyResume }: PersistenceParams) {
    const [resumes, setResumes] = useState<UserResume[]>([]);
    const [activeResumeId, setActiveResumeId] = useState<string | null>(null);
    const [saveStatus, setSaveStatus] = useState<ResumeSaveStatus>("idle");
    const [isReady, setIsReady] = useState(false);

    const initializedRef = useRef(false);
    const applyingRef = useRef(false);
    const activeResumeIdRef = useRef<string | null>(null);
    const latestRef = useRef({ masterProfile, savedJobs });
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const applyResumeRef = useRef(applyResume);

    // Mantém os refs atualizados após cada commit (leitura só em efeitos/handlers).
    useEffect(() => {
        latestRef.current = { masterProfile, savedJobs };
        applyResumeRef.current = applyResume;
    });

    const replaceInList = useCallback((resume: UserResume) => {
        setResumes((prev) => {
            const exists = prev.some((r) => r.id === resume.id);
            const next = exists ? prev.map((r) => (r.id === resume.id ? resume : r)) : [...prev, resume];
            return next.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
        });
    }, []);

    const persistNow = useCallback(async (): Promise<void> => {
        const resumeId = activeResumeIdRef.current;
        if (!resumeId) return;
        if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        setSaveStatus("saving");
        const { masterProfile: data, savedJobs: jobs } = latestRef.current;
        const result = await updateResume(resumeId, {
            title: deriveTitle(data),
            data,
            savedJobs: jobs
        });
        if (result.err) {
            setSaveStatus("error");
            return;
        }
        replaceInList(result.data);
        setSaveStatus("saved");
    }, [replaceInList]);

    const activateResume = useCallback(
        (resume: UserResume) => {
            applyingRef.current = true;
            activeResumeIdRef.current = resume.id;
            setActiveResumeId(resume.id);
            replaceInList(resume);
            applyResumeRef.current(resume);
        },
        [replaceInList]
    );

    // Carga inicial (uma vez): lista → default/primeiro → importa rascunho local se servidor vazio.
    useEffect(() => {
        if (initializedRef.current) return;
        initializedRef.current = true;
        let cancelled = false;

        void (async () => {
            const listResult = await listResumes();
            if (cancelled) return;
            if (listResult.err) {
                setSaveStatus("error");
                setIsReady(true);
                return;
            }

            let all = listResult.data;
            let active = all.find((r) => r.isDefault) ?? all[0];

            if (!active) {
                const created = await createResume({
                    data: latestRef.current.masterProfile,
                    savedJobs: latestRef.current.savedJobs
                });
                if (created.err) {
                    setSaveStatus("error");
                    setIsReady(true);
                    return;
                }
                active = created.data;
                all = [active];
            } else if (isEmptyResumeData(active.data)) {
                const draft = readLocalDraft();
                if (draft) {
                    const updated = await updateResume(active.id, {
                        title: deriveTitle(draft.data),
                        data: draft.data,
                        savedJobs: draft.savedJobs
                    });
                    if (!updated.err) {
                        active = updated.data;
                        all = all.map((r) => (r.id === active.id ? active : r));
                        clearLocalDraft();
                    }
                } else if (!isEmptyResumeData(latestRef.current.masterProfile)) {
                    // Sem rascunho local: o estado inicial do editor é o currículo de
                    // exemplo (sampleData). Semeia esse estado no servidor para o
                    // usuário novo começar com o mesmo seed do fluxo pré-login.
                    const initial = latestRef.current.masterProfile;
                    const seeded = await updateResume(active.id, {
                        title: deriveTitle(initial),
                        data: initial,
                        savedJobs: latestRef.current.savedJobs
                    });
                    if (!seeded.err) {
                        active = seeded.data;
                        all = all.map((r) => (r.id === active.id ? active : r));
                    }
                }
            }

            if (cancelled) return;
            setResumes(all);
            activateResume(active);
            setIsReady(true);
        })();

        return () => {
            cancelled = true;
            // Permite reexecutar a carga na remontagem (ex.: StrictMode em dev)
            initializedRef.current = false;
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, [activateResume]);

    // Auto-save com debounce (ignora a aplicação inicial vinda do servidor).
    useEffect(() => {
        if (!isReady || !activeResumeId) return;
        if (applyingRef.current) {
            applyingRef.current = false;
            return;
        }
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            void persistNow();
        }, SAVE_DEBOUNCE_MS);
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, [masterProfile, savedJobs, isReady, activeResumeId, persistNow]);

    const switchResume = useCallback(
        async (resumeId: string) => {
            if (!resumeId || resumeId === activeResumeIdRef.current) return;
            await persistNow();
            const result = await getResume(resumeId);
            if (result.err) {
                setSaveStatus("error");
                return;
            }
            activateResume(result.data);
            setSaveStatus("idle");
        },
        [activateResume, persistNow]
    );

    const createNewResume = useCallback(async () => {
        await persistNow();
        const result = await createResume({
            title: "Novo currículo",
            data: structuredClone(emptyCVData),
            savedJobs: []
        });
        if (result.err) {
            setSaveStatus("error");
            return;
        }
        activateResume(result.data);
        setSaveStatus("idle");
    }, [activateResume, persistNow]);

    const removeResume = useCallback(
        async (resumeId: string) => {
            const wasActive = resumeId === activeResumeIdRef.current;
            // Cancela o debounce pendente: ele salvaria no currículo excluído.
            if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
            // Excluir um currículo inativo não pode perder as edições do ativo.
            if (!wasActive) await persistNow();

            const result = await deleteResume(resumeId);
            if (result.err) {
                setSaveStatus("error");
                return;
            }
            setResumes((prev) => prev.filter((r) => r.id !== resumeId));
            if (wasActive) {
                if (timerRef.current) {
                    clearTimeout(timerRef.current);
                    timerRef.current = null;
                }
                const remaining = await listResumes();
                if (!remaining.err && remaining.data[0]) {
                    setResumes(remaining.data);
                    activateResume(remaining.data[0]);
                } else if (!remaining.err) {
                    // Sem currículos restantes: zera o ativo antes de criar o novo,
                    // para createNewResume não tentar persistir no id excluído.
                    activeResumeIdRef.current = null;
                    setActiveResumeId(null);
                    await createNewResume();
                } else {
                    setSaveStatus("error");
                }
            }
        },
        [activateResume, createNewResume, persistNow]
    );

    return {
        resumes,
        activeResumeId,
        saveStatus,
        isReady,
        switchResume,
        createNewResume,
        removeResume
    };
}
