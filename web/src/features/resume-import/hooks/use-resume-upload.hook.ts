import type { CVData } from "../../../types/cv.model";
import { useTaskPolling } from "../../../hooks/use-task-polling.hook";
import { createResumeParseTask, getTask } from "../../../services/task.service";

/** Upload de arquivo (PDF/TXT): resultado estruturado chega em `enrichedCV`. */
export function useResumeUpload() {
    const {
        start,
        reset,
        taskData,
        isCreating,
        createFailed,
        errorMessage,
        isPolling
    } = useTaskPolling<File>({
        queryKey: "resume-parse-task",
        createTask: (file) => createResumeParseTask(file),
        fetchTask: getTask,
        pollIntervalMs: 1500,
        createErrorFallback: "Falha ao enviar o currículo para extração."
    });

    let progress = 0;
    let statusLabel = "";

    if (isCreating) {
        progress = 20;
        statusLabel = "Enviando arquivo e extraindo texto bruto...";
    } else if (createFailed) {
        progress = 100;
        statusLabel = errorMessage || "Erro na leitura do arquivo.";
    } else if (taskData) {
        switch (taskData.status) {
            case "PENDING":
                progress = 40;
                statusLabel = "Texto extraído! Aguardando na fila de IA...";
                break;
            case "EXTRACTING_AI":
                progress = 75;
                statusLabel = "Estruturando experiências, formação e habilidades com IA...";
                break;
            case "DONE":
                progress = 100;
                statusLabel = "Dados do currículo extraídos com sucesso!";
                break;
            case "FAILED":
                progress = 100;
                statusLabel = taskData.errorMessage || "Ocorreu um erro durante a extração por IA.";
                break;
            default:
                progress = 0;
                statusLabel = "";
        }
    }

    const extractedCV: Omit<CVData, "style"> | null = taskData?.enrichedCV ?? null;

    return {
        startResumeUpload: (file: File) => start(file),
        reset,
        status: isCreating ? "UPLOADING" : (taskData?.status ?? "IDLE"),
        progress,
        statusLabel,
        isPending: isCreating || isPolling,
        isSuccess: taskData?.status === "DONE" && Boolean(extractedCV),
        isError: createFailed || taskData?.status === "FAILED",
        errorMessage,
        extractedCV
    };
}
