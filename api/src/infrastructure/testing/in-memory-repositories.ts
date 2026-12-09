import { randomUUID } from "node:crypto";
import type { IAiConfigRepository } from "../../domain/ports/ai-config-repository.port";
import type { ILegacyAiSettingsSource } from "../../domain/ports/legacy-ai-settings.port";
import type {
    IRefreshTokenRepository,
    StoredRefreshToken
} from "../../domain/ports/refresh-token-repository.port";
import type { IResumeRepository } from "../../domain/ports/resume-repository.port";
import type { CreateUserInput, IUserRepository } from "../../domain/ports/user-repository.port";
import type { ITaskRepository } from "../../domain/ports/task-repository.port";
import type { UserRecord } from "../../domain/users/user.types";
import type { AppSettings } from "../../domain/ai/ai-config.types";
import type { NewUserResume, UserResume, UserResumePatch } from "../../domain/resumes/user-resume.types";
import type { Task } from "../../domain/tasks/task.types";
import type { Result } from "../../shared/result";

/** Repositórios em memória para testes (mesma semântica de escopo dos Drizzle). */
export class InMemoryUserRepository implements IUserRepository {
    private readonly byId = new Map<string, UserRecord>();
    private readonly byEmail = new Map<string, string>();

    async create(input: CreateUserInput): Promise<UserRecord> {
        const now = new Date();
        const user: UserRecord = { id: randomUUID(), ...input, createdAt: now, updatedAt: now };
        this.byId.set(user.id, user);
        this.byEmail.set(user.email, user.id);
        return { ...user };
    }

    async findByEmail(email: string): Promise<UserRecord | null> {
        const id = this.byEmail.get(email);
        const user = id ? this.byId.get(id) : undefined;
        return user ? { ...user } : null;
    }

    async findById(id: string): Promise<UserRecord | null> {
        const user = this.byId.get(id);
        return user ? { ...user } : null;
    }
}

export class InMemoryRefreshTokenRepository implements IRefreshTokenRepository {
    private readonly byId = new Map<string, StoredRefreshToken>();
    private readonly byHash = new Map<string, string>();

    async create(input: { userId: string; tokenHash: string; expiresAt: Date }): Promise<StoredRefreshToken> {
        const token: StoredRefreshToken = {
            id: randomUUID(),
            userId: input.userId,
            tokenHash: input.tokenHash,
            expiresAt: input.expiresAt,
            revokedAt: null,
            createdAt: new Date()
        };
        this.byId.set(token.id, token);
        this.byHash.set(token.tokenHash, token.id);
        return { ...token };
    }

    async findByTokenHash(tokenHash: string): Promise<StoredRefreshToken | null> {
        const id = this.byHash.get(tokenHash);
        const token = id ? this.byId.get(id) : undefined;
        return token ? { ...token } : null;
    }

    async revokeById(id: string, revokedAt: Date): Promise<void> {
        const token = this.byId.get(id);
        if (token) token.revokedAt = revokedAt;
    }

    async revokeAllForUser(userId: string, revokedAt: Date): Promise<void> {
        for (const token of this.byId.values()) {
            if (token.userId === userId && !token.revokedAt) token.revokedAt = revokedAt;
        }
    }
}

export class InMemoryResumeRepository implements IResumeRepository {
    private readonly byId = new Map<string, UserResume>();

    async listByUser(userId: string): Promise<UserResume[]> {
        return [...this.byId.values()]
            .filter((resume) => resume.userId === userId)
            .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.updatedAt.getTime() - a.updatedAt.getTime())
            .map((resume) => structuredClone(resume));
    }

    async getByIdForUser(userId: string, resumeId: string): Promise<UserResume | null> {
        const resume = this.byId.get(resumeId);
        return resume && resume.userId === userId ? structuredClone(resume) : null;
    }

    async create(input: NewUserResume): Promise<UserResume> {
        const now = new Date();
        const resume: UserResume = { id: randomUUID(), ...structuredClone(input), createdAt: now, updatedAt: now };
        this.byId.set(resume.id, resume);
        return structuredClone(resume);
    }

    async updateByUser(userId: string, resumeId: string, patch: UserResumePatch): Promise<UserResume | null> {
        const current = this.byId.get(resumeId);
        if (!current || current.userId !== userId) return null;
        const updated: UserResume = { ...current, ...structuredClone(patch), updatedAt: new Date() };
        this.byId.set(resumeId, updated);
        return structuredClone(updated);
    }

    async deleteByUser(userId: string, resumeId: string): Promise<boolean> {
        const current = this.byId.get(resumeId);
        if (!current || current.userId !== userId) return false;
        return this.byId.delete(resumeId);
    }
}

export class InMemoryAiConfigRepository implements IAiConfigRepository {
    private readonly byUser = new Map<string, AppSettings>();

    async getSettings(userId: string): Promise<AppSettings | null> {
        const settings = this.byUser.get(userId);
        return settings ? { ...settings } : null;
    }

    async saveSettings(userId: string, settings: AppSettings): Promise<void> {
        this.byUser.set(userId, { ...settings });
    }

    async clearSettings(userId: string): Promise<void> {
        this.byUser.delete(userId);
    }
}

export class InMemoryTaskRepository implements ITaskRepository {
    private readonly byId = new Map<string, Task>();

    async save(task: Task): Promise<void> {
        this.byId.set(task.id, structuredClone(task));
    }

    async getByIdForUser(taskId: string, userId: string): Promise<Task | null> {
        const task = this.byId.get(taskId);
        return task && task.userId === userId ? structuredClone(task) : null;
    }

    async updateForUser(
        taskId: string,
        userId: string,
        updates: Partial<Omit<Task, "id" | "createdAt" | "userId">>
    ): Promise<Result<Error, Task>> {
        const current = this.byId.get(taskId);
        if (!current || current.userId !== userId) {
            return { err: new Error(`Task ${taskId} não encontrada para o usuário informado.`) };
        }
        const updated: Task = { ...current, ...structuredClone(updates), updatedAt: Date.now() };
        this.byId.set(taskId, updated);
        return { data: structuredClone(updated) };
    }
}

/** Stub de origem legada para testes: devolve a config configurada uma única vez. */
export class StubLegacyAiSettingsSource implements ILegacyAiSettingsSource {
    cleared = false;

    constructor(private settings: AppSettings | null) {}

    async getLegacySettings(): Promise<AppSettings | null> {
        return this.settings ? { ...this.settings } : null;
    }

    async clearLegacySettings(): Promise<void> {
        this.cleared = true;
        this.settings = null;
    }
}
