import type { FastifyReply, FastifyRequest } from "fastify";
import type { TaskLifecycleService } from "../../../application/use-cases/task-lifecycle.service";
import type { CreateLinkedinTaskDTO } from "../../../application/use-cases/task-lifecycle.service";
import { extractResumeTextFromFile } from "../../../infrastructure/parser/text-extractor.service";
import { validateResumeFile } from "../../../infrastructure/parser/file-validator";
import { NotFoundError, ValidationError } from "../../../domain/errors/validation.error";
import { getRequestUserId } from "../hooks/authenticate";
import type { CVData } from "../../../domain/resume/resume.types";
import type { NormalizedJobDescription } from "../../../domain/jobs/normalized-job-description.types";

export class TaskController {
    constructor(private readonly tasks: TaskLifecycleService) {}

    async create(request: FastifyRequest<{ Body: CreateLinkedinTaskDTO }>, reply: FastifyReply) {
        const task = await this.tasks.createLinkedinTask(getRequestUserId(request), request.body);
        return reply.status(201).send(task);
    }

    async curate(
        request: FastifyRequest<{ Body: { job: NormalizedJobDescription; cv: CVData } }>,
        reply: FastifyReply
    ) {
        const task = await this.tasks.createCurationTask(getRequestUserId(request), request.body.job, request.body.cv);
        return reply.status(201).send(task);
    }

    async parseResume(request: FastifyRequest, reply: FastifyReply) {
        const uploadedFile = await request.file();
        if (!uploadedFile) {
            throw new ValidationError("Nenhum arquivo foi enviado. Anexe um currículo em formato .pdf ou .txt.");
        }

        const buffer = await uploadedFile.toBuffer();
        const validatedFile = validateResumeFile({
            filename: uploadedFile.filename,
            mimetype: uploadedFile.mimetype,
            buffer,
            truncated: uploadedFile.file.truncated
        });

        const rawResumeText = await extractResumeTextFromFile(validatedFile);
        const task = await this.tasks.createResumeParseTask(getRequestUserId(request), rawResumeText, validatedFile.sanitizedFilename);
        return reply.status(201).send(task);
    }

    async get(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
        const task = await this.tasks.getTask(getRequestUserId(request), request.params.id);
        if (!task) {
            throw new NotFoundError("Task não encontrada.");
        }
        return reply.status(200).send(task);
    }
}
