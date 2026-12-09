import { describe, it, expect } from "vitest";
import { InMemoryResumeRepository, InMemoryTaskRepository } from "../../../infrastructure/testing/in-memory-repositories";
import { TaskLifecycleService } from "../task-lifecycle.service";
import {
    DeleteUserResumeUseCase,
    GetUserResumeUseCase,
    ListUserResumesUseCase,
    SaveUserResumeUseCase
} from "./resume.use-cases";
import { EMPTY_RESUME_DATA } from "../../../domain/resumes/user-resume.types";
import type { ITaskEnqueuer } from "../../../domain/ports/task-enqueuer.port";
import type { CVData } from "../../../domain/resume/resume.types";

const USER_A = "user-a";
const USER_B = "user-b";

function cvFor(name: string): CVData {
    return {
        ...structuredClone(EMPTY_RESUME_DATA),
        personal: { ...EMPTY_RESUME_DATA.personal, fullName: name }
    };
}

describe("Isolamento multi-tenant de currículos", () => {
    const repository = new InMemoryResumeRepository();
    const list = new ListUserResumesUseCase(repository);
    const get = new GetUserResumeUseCase(repository);
    const save = new SaveUserResumeUseCase(repository);
    const remove = new DeleteUserResumeUseCase(repository);

    it("owner creates/lists/gets/updates; other user sees nothing and gets 404", async () => {
        const created = await save.execute({ userId: USER_A, data: cvFor("Maria A") });
        expect(created.isDefault).toBe(true);
        expect(created.title).toBe("Maria A");

        expect(await list.execute(USER_A)).toHaveLength(1);
        expect(await list.execute(USER_B)).toHaveLength(0);

        const fetched = await get.execute(USER_A, created.id);
        expect(fetched.data.personal.fullName).toBe("Maria A");

        await expect(get.execute(USER_B, created.id)).rejects.toThrow(/não encontrado/);
        await expect(
            save.execute({ userId: USER_B, id: created.id, data: cvFor("Invasor") })
        ).rejects.toThrow(/não encontrado/);
        await expect(remove.execute(USER_B, created.id)).rejects.toThrow(/não encontrado/);

        const updated = await save.execute({
            userId: USER_A,
            id: created.id,
            title: "CV da Maria",
            data: cvFor("Maria Silva")
        });
        expect(updated.title).toBe("CV da Maria");
        expect(updated.data.personal.fullName).toBe("Maria Silva");
    });

    it("second resume is not default; deleting default promotes the next one", async () => {
        const second = await save.execute({ userId: USER_A, data: cvFor("Maria Outros") });
        expect(second.isDefault).toBe(false);

        const [first] = await list.execute(USER_A);
        await remove.execute(USER_A, first.id);

        const remaining = await list.execute(USER_A);
        expect(remaining).toHaveLength(1);
        expect(remaining[0].isDefault).toBe(true);
    });
});

describe("Isolamento de tasks por usuário", () => {
    it("enqueues with owner userId and blocks cross-user reads/updates", async () => {
        const enqueued: string[] = [];
        const enqueuer: ITaskEnqueuer = {
            enqueueLinkedinTailor: async (userId, taskId) => { enqueued.push(`${userId}:${taskId}`); },
            enqueueAiTailor: async () => undefined,
            enqueueResumeParse: async () => undefined
        };
        const tasks = new TaskLifecycleService(new InMemoryTaskRepository(), enqueuer);

        const created = await tasks.createLinkedinTask(USER_A, {
            linkedinJobId: "1234567890",
            cv: cvFor("Maria A")
        });
        expect(enqueued).toEqual([`${USER_A}:${created.id}`]);

        expect(await tasks.getTask(USER_B, created.id)).toBeNull();
        expect((await tasks.getTask(USER_A, created.id))?.id).toBe(created.id);

        const crossUpdate = await tasks.updateTask(USER_B, created.id, { status: "DONE" });
        expect(crossUpdate.err).toBeDefined();

        const ownUpdate = await tasks.updateTask(USER_A, created.id, { status: "EXTRACTING_AI" });
        expect(ownUpdate.err).toBeUndefined();
        expect(ownUpdate.data?.status).toBe("EXTRACTING_AI");
    });
});
