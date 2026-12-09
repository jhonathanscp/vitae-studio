import type { FastifyReply, FastifyRequest } from "fastify";
import type { ManageAiConfigUseCase } from "../../../application/use-cases/manage-ai-config.use-case";
import { getRequestUserId } from "../hooks/authenticate";
import type {
    ListModelsDTO,
    ListModelsResponseDTO,
    TestConnectionDTO,
    UpdateSettingsDTO
} from "../../../domain/ai/ai-config.types";

export class SettingsController {
    constructor(private readonly aiConfig: ManageAiConfigUseCase) {}

    async get(request: FastifyRequest, reply: FastifyReply) {
        const settings = await this.aiConfig.getPublicSettings(getRequestUserId(request));
        return reply.status(200).send(settings);
    }

    async update(request: FastifyRequest<{ Body: UpdateSettingsDTO }>, reply: FastifyReply) {
        const updated = await this.aiConfig.updateSettings(getRequestUserId(request), request.body);
        return reply.status(200).send(updated);
    }

    async testConnection(request: FastifyRequest<{ Body: TestConnectionDTO }>, reply: FastifyReply) {
        const result = await this.aiConfig.testConnection(getRequestUserId(request), request.body);
        return reply.status(200).send(result);
    }

    async listModels(request: FastifyRequest<{ Body: ListModelsDTO }>, reply: FastifyReply) {
        const models: string[] = await this.aiConfig.listModels(getRequestUserId(request), request.body);
        const body: ListModelsResponseDTO = { models };
        return reply.status(200).send(body);
    }
}
