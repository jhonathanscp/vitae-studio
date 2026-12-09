import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { TaskResponse } from "../types/task.types";
import type { ApiError } from "../services/http-client";

interface UseTaskPollingParams<TVars> {
    queryKey: string;
    createTask: (vars: TVars) => Promise<Result<ApiError, TaskResponse>>;
    fetchTask: (taskId: string) => Promise<Result<ApiError, TaskResponse>>;
    pollIntervalMs?: number;
    createErrorFallback: string;
}

/**
 * Polling único de jobs assíncronos (criar task -> GET /tasks/:id a cada
 * intervalo até DONE/FAILED). Compartilhado por tailoring (texto/link),
 * parse de arquivo. Os labels de progresso ficam em cada feature.
 */
export function useTaskPolling<TVars>({
    queryKey,
    createTask,
    fetchTask,
    pollIntervalMs = 2000,
    createErrorFallback
}: UseTaskPollingParams<TVars>) {
    const [taskId, setTaskId] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const createMutation = useMutation({
        mutationFn: async (vars: TVars) => {
            setErrorMsg(null);
            const result = await createTask(vars);
            if (result.err) throw new Error(result.err.message);
            return result.data;
        },
        onSuccess: (data) => {
            if (data?.id) setTaskId(data.id);
        },
        onError: (err: unknown) => {
            setErrorMsg(err instanceof Error ? err.message : createErrorFallback);
        }
    });

    const taskQuery = useQuery({
        queryKey: [queryKey, taskId],
        queryFn: async () => {
            if (!taskId) return null;
            const result = await fetchTask(taskId);
            if (result.err) throw new Error(result.err.message);
            return result.data;
        },
        enabled: !!taskId,
        refetchInterval: (query) => {
            const task = query.state.data;
            if (!task) return pollIntervalMs;
            return task.status === "DONE" || task.status === "FAILED" ? false : pollIntervalMs;
        }
    });

    const taskData: TaskResponse | null = taskQuery.data ?? null;

    const start = (vars: TVars) => {
        setTaskId(null);
        setErrorMsg(null);
        createMutation.mutate(vars);
    };

    const reset = () => {
        setTaskId(null);
        setErrorMsg(null);
        createMutation.reset();
    };

    return {
        start,
        reset,
        taskData,
        isCreating: createMutation.isPending,
        createFailed: createMutation.isError,
        errorMessage:
            errorMsg || (taskData?.status === "FAILED" ? taskData.errorMessage : null),
        isPolling: !!taskId && taskData?.status !== "DONE" && taskData?.status !== "FAILED"
    };
}
