import type { IResumeRepository } from "../../../domain/ports/resume-repository.port";
import type { CVData, CuratedJobResume } from "../../../domain/resume/resume.types";
import type { UserResume } from "../../../domain/resumes/user-resume.types";
import { NotFoundError } from "../../../domain/errors/validation.error";

export class ListUserResumesUseCase {
    constructor(private readonly resumes: IResumeRepository) {}

    execute(userId: string): Promise<UserResume[]> {
        return this.resumes.listByUser(userId);
    }
}

export class GetUserResumeUseCase {
    constructor(private readonly resumes: IResumeRepository) {}

    async execute(userId: string, resumeId: string): Promise<UserResume> {
        const resume = await this.resumes.getByIdForUser(userId, resumeId);
        if (!resume) throw new NotFoundError("Currículo não encontrado.");
        return resume;
    }
}

export interface SaveUserResumeInput {
    userId: string;
    id?: string;
    title?: string;
    data: CVData;
    savedJobs?: CuratedJobResume[];
}

function deriveTitle(data: CVData): string {
    return (
        data.personal.fullName.trim() ||
        data.personal.title.trim() ||
        "Currículo sem título"
    );
}

export class SaveUserResumeUseCase {
    constructor(private readonly resumes: IResumeRepository) {}

    async execute(input: SaveUserResumeInput): Promise<UserResume> {
        if (input.id) {
            const existing = await this.resumes.getByIdForUser(input.userId, input.id);
            if (!existing) throw new NotFoundError("Currículo não encontrado.");

            const updated = await this.resumes.updateByUser(input.userId, input.id, {
                title: input.title?.trim() || existing.title,
                data: input.data,
                theme: input.data.style,
                ...(input.savedJobs !== undefined ? { savedJobs: input.savedJobs } : {})
            });
            if (!updated) throw new NotFoundError("Currículo não encontrado.");
            return updated;
        }

        const existingResumes = await this.resumes.listByUser(input.userId);
        return this.resumes.create({
            userId: input.userId,
            title: input.title?.trim() || deriveTitle(input.data),
            isDefault: existingResumes.length === 0,
            data: input.data,
            theme: input.data.style,
            savedJobs: input.savedJobs ?? []
        });
    }
}

export class DeleteUserResumeUseCase {
    constructor(private readonly resumes: IResumeRepository) {}

    async execute(userId: string, resumeId: string): Promise<void> {
        const existing = await this.resumes.getByIdForUser(userId, resumeId);
        if (!existing) throw new NotFoundError("Currículo não encontrado.");

        await this.resumes.deleteByUser(userId, resumeId);

        if (existing.isDefault) {
            const remaining = await this.resumes.listByUser(userId);
            const nextDefault = remaining[0];
            if (nextDefault) {
                await this.resumes.updateByUser(userId, nextDefault.id, { isDefault: true });
            }
        }
    }
}
