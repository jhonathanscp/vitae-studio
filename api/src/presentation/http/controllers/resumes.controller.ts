import type { FastifyReply, FastifyRequest } from "fastify";
import {
    DeleteUserResumeUseCase,
    GetUserResumeUseCase,
    ListUserResumesUseCase,
    SaveUserResumeUseCase
} from "../../../application/use-cases/resumes/resume.use-cases";
import type { CVData, CuratedJobResume } from "../../../domain/resume/resume.types";
import { getRequestUserId } from "../hooks/authenticate";

interface SaveResumeBody {
    title?: string;
    data: CVData;
    savedJobs?: CuratedJobResume[];
}

export class ResumesController {
    constructor(
        private readonly listUseCase: ListUserResumesUseCase,
        private readonly getUseCase: GetUserResumeUseCase,
        private readonly saveUseCase: SaveUserResumeUseCase,
        private readonly deleteUseCase: DeleteUserResumeUseCase
    ) {}

    async list(request: FastifyRequest, reply: FastifyReply) {
        const resumes = await this.listUseCase.execute(getRequestUserId(request));
        return reply.status(200).send(resumes);
    }

    async get(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
        const resume = await this.getUseCase.execute(getRequestUserId(request), request.params.id);
        return reply.status(200).send(resume);
    }

    async create(request: FastifyRequest<{ Body: SaveResumeBody }>, reply: FastifyReply) {
        const resume = await this.saveUseCase.execute({
            userId: getRequestUserId(request),
            title: request.body.title,
            data: request.body.data,
            savedJobs: request.body.savedJobs
        });
        return reply.status(201).send(resume);
    }

    async update(request: FastifyRequest<{ Params: { id: string }; Body: SaveResumeBody }>, reply: FastifyReply) {
        const resume = await this.saveUseCase.execute({
            userId: getRequestUserId(request),
            id: request.params.id,
            title: request.body.title,
            data: request.body.data,
            savedJobs: request.body.savedJobs
        });
        return reply.status(200).send(resume);
    }

    async delete(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
        await this.deleteUseCase.execute(getRequestUserId(request), request.params.id);
        return reply.status(204).send();
    }
}
