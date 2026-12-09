import type { CVData, TargetedCuration } from "../../../types/cv.model";
import type { TaskStatus } from "../../../types/task.types";
import { useTaskPolling } from "../../../hooks/use-task-polling.hook";
import { createLinkedinTailorTask, getTask } from "../../../services/task.service";

/**
 * Tailoring via LinkedIn: mesmo contrato do fluxo de texto —
 * o resultado chega em `curationResult`, nunca em `enrichedCV`.
 */
export function useLinkedinTailor() {
    const {
        start,
        reset,
        taskData,
        isCreating,
        createFailed,
        errorMessage,
        isPolling
    } = useTaskPolling<{ linkedinJobId: string; cv: CVData }>({
        queryKey: "linkedin-tailor-task",
        createTask: ({ linkedinJobId, cv }) => createLinkedinTailorTask(linkedinJobId, cv),
        fetchTask: getTask,
        pollIntervalMs: 2000,
        createErrorFallback: "Falha ao iniciar a tarefa de adaptação."
    });

    const status: TaskStatus | "IDLE" = isCreating
        ? "PENDING"
        : taskData
          ? taskData.status
          : "IDLE";

    let progress = 0;
    let statusLabel = "";

    if (isCreating) {
        progress = 5;
        statusLabel = "Enviando currículo ao servidor...";
    } else if (createFailed) {
        progress = 100;
        statusLabel = errorMessage || "Erro ao conectar com a API.";
    } else if (taskData) {
        switch (taskData.status) {
            case "PENDING":
                progress = 15;
                statusLabel = "Aguardando na fila de processamento...";
                break;
            case "EXTRACTING_LINKEDIN":
                progress = 45;
                statusLabel = "Buscando e normalizando os dados da vaga no LinkedIn...";
                break;
            case "EXTRACTING_AI":
                progress = 75;
                statusLabel = "Analisando requisitos e otimizando o currículo com IA...";
                break;
            case "DONE":
                progress = 100;
                statusLabel = "Currículo otimizado com sucesso!";
                break;
            case "FAILED":
                progress = 100;
                statusLabel = taskData.errorMessage || "Ocorreu um erro no processamento da tarefa.";
                break;
            default:
                progress = 0;
                statusLabel = "";
        }
    }

    const curationResult: TargetedCuration | null = taskData?.curationResult ?? null;

    return {
        startLinkedinTailor: (linkedinJobId: string, cv: CVData) => start({ linkedinJobId, cv }),
        reset,
        status,
        progress,
        statusLabel,
        isPending: isCreating || isPolling,
        isSuccess: taskData?.status === "DONE" && Boolean(curationResult),
        isError: createFailed || taskData?.status === "FAILED",
        errorMessage,
        curationResult
    };
}
