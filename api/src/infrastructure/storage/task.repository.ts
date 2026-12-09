import type Redis from "ioredis";
import type { ITaskRepository } from "../../domain/ports/task-repository.port";
import type { Task } from "../../domain/tasks/task.types";
import type { Result } from "../../shared/result";

const TASK_TTL_SECONDS = 3600;
const keyFor = (taskId: string): string => `tasks:${taskId}`;

/** Tasks no Redis (TTL 1h), sempre acessadas com escopo de usuário. */
export class RedisTaskRepository implements ITaskRepository {
    constructor(private readonly redis: Redis) {}

    async save(task: Task): Promise<void> {
        await this.redis.set(keyFor(task.id), JSON.stringify(task), "EX", TASK_TTL_SECONDS);
    }

    async getByIdForUser(taskId: string, userId: string): Promise<Task | null> {
        const raw = await this.redis.get(keyFor(taskId));
        if (!raw) return null;
        const task = JSON.parse(raw) as Task;
        return task.userId === userId ? task : null;
    }

    async updateForUser(
        taskId: string,
        userId: string,
        updates: Partial<Omit<Task, "id" | "createdAt" | "userId">>
    ): Promise<Result<Error, Task>> {
        const current = await this.getByIdForUser(taskId, userId);
        if (!current) {
            return { err: new Error(`Task ${taskId} não encontrada para o usuário informado.`) };
        }
        const updated: Task = { ...current, ...updates, updatedAt: Date.now() };
        // KEEPTTL: preserva o EX definido no save (SET simples apagaria o TTL).
        await this.redis.set(keyFor(taskId), JSON.stringify(updated), "KEEPTTL");
        return { data: updated };
    }
}
