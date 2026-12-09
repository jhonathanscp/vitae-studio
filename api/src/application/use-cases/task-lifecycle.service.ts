import { v4 as uuidv4 } from "uuid";
import type { ITaskRepository } from "../../domain/ports/task-repository.port";
import type { ITaskEnqueuer } from "../../domain/ports/task-enqueuer.port";
import type { CVData } from "../../domain/resume/resume.types";
import type { NormalizedJobDescription } from "../../domain/jobs/normalized-job-description.types";
import type { Task, TaskResponseDTO } from "../../domain/tasks/task.types";
import type { Result } from "../../shared/result";

export interface CreateLinkedinTaskDTO {
    linkedinJobId: string;
    cv: CVData;
}

/**
 * Ciclo de vida da task: persiste o registro e enfileira o trabalho.
 * Não conhece Redis nem BullMQ (apenas as portas).
 */
export class TaskLifecycleService {
    constructor(
        private readonly repository: ITaskRepository,
        private readonly enqueuer: ITaskEnqueuer
    ) {}

    async createLinkedinTask(userId: string, dto: CreateLinkedinTaskDTO): Promise<TaskResponseDTO> {
        const now = Date.now();
        const task: Task = {
            id: uuidv4(),
            userId,
            status: "PENDING",
            linkedinJobId: dto.linkedinJobId,
            rawHtml: null,
            cv: dto.cv,
            enrichedCV: null,
            errorMessage: null,
            createdAt: now,
            updatedAt: now
        };
        await this.repository.save(task);
        await this.enqueuer.enqueueLinkedinTailor(userId, task.id, dto.linkedinJobId, dto.cv);
        return this.mapToResponseDTO(task);
    }

    async createCurationTask(userId: string, job: NormalizedJobDescription, cv: CVData): Promise<TaskResponseDTO> {
        const now = Date.now();
        const task: Task = {
            id: uuidv4(),
            userId,
            status: "PENDING",
            linkedinJobId: `curation:${job.roleTitle.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
            rawHtml: null,
            jobTitle: job.roleTitle,
            jobDescription: job.jobDescription,
            cv,
            enrichedCV: null,
            curationResult: null,
            errorMessage: null,
            createdAt: now,
            updatedAt: now
        };
        await this.repository.save(task);
        await this.enqueuer.enqueueAiTailor(userId, task.id, cv, job);
        return this.mapToResponseDTO(task);
    }

    async createResumeParseTask(userId: string, rawResumeText: string, sourceFilename = "resume-upload"): Promise<TaskResponseDTO> {
        const now = Date.now();
        const task: Task = {
            id: uuidv4(),
            userId,
            status: "PENDING",
            linkedinJobId: `upload:${sourceFilename}`,
            rawHtml: null,
            rawResumeText,
            cv: null,
            enrichedCV: null,
            errorMessage: null,
            createdAt: now,
            updatedAt: now
        };
        await this.repository.save(task);
        await this.enqueuer.enqueueResumeParse(userId, task.id, rawResumeText);
        return this.mapToResponseDTO(task);
    }

    async getTask(userId: string, taskId: string): Promise<TaskResponseDTO | null> {
        const task = await this.repository.getByIdForUser(taskId, userId);
        return task ? this.mapToResponseDTO(task) : null;
    }

    updateTask(
        userId: string,
        taskId: string,
        updates: Partial<Omit<Task, "id" | "createdAt" | "userId">>
    ): Promise<Result<Error, Task>> {
        return this.repository.updateForUser(taskId, userId, updates);
    }

    private mapToResponseDTO(task: Task): TaskResponseDTO {
        return {
            id: task.id,
            status: task.status,
            linkedinJobId: task.linkedinJobId,
            enrichedCV: task.enrichedCV,
            curationResult: task.curationResult,
            errorMessage: task.errorMessage,
            updatedAt: task.updatedAt
        };
    }
}
