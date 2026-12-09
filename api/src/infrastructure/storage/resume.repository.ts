import { and, desc, eq } from "drizzle-orm";
import type { AppDatabase } from "../database/client";
import { resumes } from "../database/schema";
import type { IResumeRepository } from "../../domain/ports/resume-repository.port";
import type {
    NewUserResume,
    UserResume,
    UserResumePatch
} from "../../domain/resumes/user-resume.types";

type ResumeRow = typeof resumes.$inferSelect;

function toRecord(row: ResumeRow): UserResume {
    return {
        id: row.id,
        userId: row.userId,
        title: row.title,
        isDefault: row.isDefault,
        data: row.data,
        theme: row.theme,
        savedJobs: row.savedJobs ?? [],
        createdAt: row.createdAt,
        updatedAt: row.updatedAt
    };
}

export class DrizzleResumeRepository implements IResumeRepository {
    constructor(private readonly db: AppDatabase) {}

    async listByUser(userId: string): Promise<UserResume[]> {
        const rows = await this.db
            .select()
            .from(resumes)
            .where(eq(resumes.userId, userId))
            .orderBy(desc(resumes.isDefault), desc(resumes.updatedAt));
        return rows.map(toRecord);
    }

    async getByIdForUser(userId: string, resumeId: string): Promise<UserResume | null> {
        const [row] = await this.db
            .select()
            .from(resumes)
            .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
            .limit(1);
        return row ? toRecord(row) : null;
    }

    async create(input: NewUserResume): Promise<UserResume> {
        const [row] = await this.db.insert(resumes).values(input).returning();
        return toRecord(row);
    }

    async updateByUser(
        userId: string,
        resumeId: string,
        patch: UserResumePatch
    ): Promise<UserResume | null> {
        const [row] = await this.db
            .update(resumes)
            .set(patch)
            .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
            .returning();
        return row ? toRecord(row) : null;
    }

    async deleteByUser(userId: string, resumeId: string): Promise<boolean> {
        const deleted = await this.db
            .delete(resumes)
            .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
            .returning({ id: resumes.id });
        return deleted.length > 0;
    }
}
