import type { NewUserResume, UserResume, UserResumePatch } from "../resumes/user-resume.types";

export interface IResumeRepository {
    listByUser(userId: string): Promise<UserResume[]>;
    getByIdForUser(userId: string, resumeId: string): Promise<UserResume | null>;
    create(input: NewUserResume): Promise<UserResume>;
    updateByUser(userId: string, resumeId: string, patch: UserResumePatch): Promise<UserResume | null>;
    deleteByUser(userId: string, resumeId: string): Promise<boolean>;
}
