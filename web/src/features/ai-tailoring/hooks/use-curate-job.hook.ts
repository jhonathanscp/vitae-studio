import type { CVData, TargetedCuration } from "../../../types/cv.model";
import { useTaskPolling } from "../../../hooks/use-task-polling.hook";
import {
    createCurateTask,
    getTask,
    type JobDescriptionInput
} from "../../../services/task.service";

export interface CurateJobParams {
    job: JobDescriptionInput;
    cv: CVData;
}

/** Tailoring por texto colado da vaga (prompt unificado). */
export function useCurateJob() {
    const {
        start,
        reset,
        taskData,
        isCreating,
        createFailed,
        errorMessage,
        isPolling
    } = useTaskPolling<CurateJobParams>({
        queryKey: "curation-task",
        createTask: ({ job, cv }) => createCurateTask(job, cv),
        fetchTask: getTask,
        pollIntervalMs: 1500,
        createErrorFallback: "Falha ao iniciar a curadoria por vaga."
    });

    let progress = 0;
    let statusLabel = "";

    if (isCreating) {
        progress = 10;
        statusLabel = "Enviando dados da vaga e perfil mestre...";
    } else if (createFailed) {
        progress = 100;
        statusLabel = errorMessage || "Erro ao conectar com a API de curadoria.";
    } else if (taskData) {
        switch (taskData.status) {
            case "PENDING":
                progress = 25;
                statusLabel = "Aguardando na fila de curadoria...";
                break;
            case "EXTRACTING_AI":
                progress = 75;
                statusLabel = "Curando experiências e compactando para 1 página A4 com IA...";
                break;
            case "DONE":
                progress = 100;
                statusLabel = "Currículo calibrado com sucesso para 1 página A4!";
                break;
            case "FAILED":
                progress = 100;
                statusLabel = taskData.errorMessage || "Ocorreu um erro no processamento da curadoria.";
                break;
            default:
                progress = 0;
                statusLabel = "";
        }
    }

    const curationResult: TargetedCuration | null = taskData?.curationResult ?? null;

    return {
        startCuration: (job: JobDescriptionInput, cv: CVData) => start({ job, cv }),
        reset,
        progress,
        statusLabel,
        isPending: isCreating || isPolling,
        isSuccess: taskData?.status === "DONE" && Boolean(curationResult),
        isError: createFailed || taskData?.status === "FAILED",
        errorMessage,
        curationResult
    };
}
