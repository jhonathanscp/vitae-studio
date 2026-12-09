import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    fetchProviderModels,
    getSettings,
    ListModelsPayload,
    PublicSettings,
    testSettingsConnection,
    TestConnectionPayload,
    TestConnectionResponse,
    updateSettings,
    UpdateSettingsPayload
} from "../services/settings.service";

export const SETTINGS_QUERY_KEY = ["app-settings"] as const;

export function useSettings() {
    const queryClient = useQueryClient();

    const settingsQuery = useQuery({
        queryKey: SETTINGS_QUERY_KEY,
        queryFn: async (): Promise<PublicSettings> => {
            const result = await getSettings();
            if (result.err) {
                throw new Error(result.err.message);
            }
            return result.data;
        },
        retry: 1,
        staleTime: 30000,
        refetchOnWindowFocus: false
    });

    // Saúde do provedor salvo: sonda real via POST /settings/test (sem apiKey no
    // corpo — o servidor resolve a chave persistida do mesmo provedor). Sem isto
    // o pill só reflete "chave salva", ficando verde mesmo com provedor fora do ar.
    const savedSettings = settingsQuery.data;
    const healthQuery = useQuery({
        queryKey: [
            "app-settings-health",
            savedSettings?.provider ?? "",
            savedSettings?.model ?? "",
            savedSettings?.baseUrl ?? "",
            savedSettings?.updatedAt ?? 0
        ] as const,
        enabled: Boolean(savedSettings?.isConfigured),
        queryFn: async (): Promise<TestConnectionResponse> => {
            const result = await testSettingsConnection({
                provider: savedSettings!.provider,
                model: savedSettings!.model,
                baseUrl: savedSettings!.baseUrl
            });
            if (result.err) {
                throw new Error(result.err.message);
            }
            if (!result.data.ok) {
                throw new Error(result.data.message);
            }
            return result.data;
        },
        retry: false,
        staleTime: 5 * 60_000,
        refetchOnWindowFocus: false
    });

    const providerStatus: "unconfigured" | "checking" | "healthy" | "unhealthy" = !savedSettings?.isConfigured
        ? "unconfigured"
        : healthQuery.isError
          ? "unhealthy"
          : healthQuery.isSuccess
            ? "healthy"
            : "checking";

    const saveMutation = useMutation({
        mutationFn: async (payload: UpdateSettingsPayload) => {
            const result = await updateSettings(payload);
            if (result.err) {
                throw new Error(result.err.message);
            }
            return result.data;
        },
        onSuccess: (updated) => {
            queryClient.setQueryData(SETTINGS_QUERY_KEY, updated);
        }
    });

    const testMutation = useMutation({
        mutationFn: async (payload: TestConnectionPayload) => {
            const result = await testSettingsConnection(payload);
            if (result.err) {
                throw new Error(result.err.message);
            }
            return result.data;
        }
    });

    const modelsMutation = useMutation({
        mutationFn: async (payload: ListModelsPayload) => {
            const result = await fetchProviderModels(payload);
            if (result.err) {
                throw new Error(result.err.message);
            }
            return result.data;
        }
    });

    return {
        settings: settingsQuery.data ?? null,
        isLoading: settingsQuery.isLoading,
        isFetched: settingsQuery.isFetched,
        isError: settingsQuery.isError,
        error: settingsQuery.error instanceof Error ? settingsQuery.error.message : null,
        isConfigured: Boolean(settingsQuery.data?.isConfigured),
        providerStatus,
        refetchSettings: settingsQuery.refetch,
        saveSettings: saveMutation.mutateAsync,
        isSaving: saveMutation.isPending,
        testConnection: testMutation.mutateAsync,
        isTesting: testMutation.isPending,
        loadModels: modelsMutation.mutateAsync,
        isLoadingModels: modelsMutation.isPending
    };
}
