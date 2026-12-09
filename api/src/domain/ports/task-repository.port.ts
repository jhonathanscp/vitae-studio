import type { Result } from "../../shared/result";
import type { Task } from "../tasks/task.types";

export interface ITaskRepository {
    save(task: Task): Promise<void>;
    getByIdForUser(taskId: string, userId: string): Promise<Task | null>;
    updateForUser(
        taskId: string,
        userId: string,
        updates: Partial<Omit<Task, "id" | "createdAt" | "userId">>
    ): Promise<Result<Error, Task>>;
}
