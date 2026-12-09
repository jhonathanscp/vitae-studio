import type { FastifyPluginAsync } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";
import type { TaskController } from "./controllers/task.controller";
import type { SettingsController } from "./controllers/settings.controller";
import type { AuthController } from "./controllers/auth.controller";
import type { ResumesController } from "./controllers/resumes.controller";
import type { AuthenticateHook } from "./hooks/authenticate";
import {
    createTaskSchema,
    curateTaskSchema,
    getTaskSchema,
    parseResumeTaskSchema
} from "./schemas/task.schema";
import {
    getSettingsSchema,
    listSettingsModelsSchema,
    testSettingsConnectionSchema,
    updateSettingsSchema
} from "./schemas/settings.schema";
import {
    loginSchema,
    meSchema,
    refreshSchema,
    registerSchema
} from "./schemas/auth.schema";
import {
    createResumeSchema,
    deleteResumeSchema,
    getResumeSchema,
    listResumesSchema,
    updateResumeSchema
} from "./schemas/resumes.schema";

export interface HttpDependencies {
    taskController: TaskController;
    settingsController: SettingsController;
    authController: AuthController;
    resumesController: ResumesController;
    authenticate: AuthenticateHook;
}

export function createRouter(deps: HttpDependencies): FastifyPluginAsync {
    return async (fastify) => {
        const typedFastify = fastify.withTypeProvider<ZodTypeProvider>();
        fastify.addHook("preHandler", deps.authenticate);

        typedFastify.get("/", async (_request, reply) => {
            return reply.status(200).send({ ok: true, message: "Pong!" });
        });

        // Auth (públicas + protegidas)
        typedFastify.post("/auth/register", { schema: registerSchema }, deps.authController.register.bind(deps.authController));
        typedFastify.post("/auth/login", { schema: loginSchema }, deps.authController.login.bind(deps.authController));
        typedFastify.post("/auth/refresh", { schema: refreshSchema }, deps.authController.refresh.bind(deps.authController));
        typedFastify.post("/auth/logout", {}, deps.authController.logout.bind(deps.authController));
        typedFastify.get("/auth/me", { schema: meSchema }, deps.authController.me.bind(deps.authController));

        // Tasks (protegidas, escopo por usuário)
        typedFastify.post("/tasks", { schema: createTaskSchema }, deps.taskController.create.bind(deps.taskController));
        typedFastify.post("/tasks/curate", { schema: curateTaskSchema }, deps.taskController.curate.bind(deps.taskController));
        typedFastify.post("/tasks/parse-resume", { schema: parseResumeTaskSchema }, deps.taskController.parseResume.bind(deps.taskController));
        typedFastify.get("/tasks/:id", { schema: getTaskSchema }, deps.taskController.get.bind(deps.taskController));

        // Currículos do usuário (protegidos)
        typedFastify.get("/resumes", { schema: listResumesSchema }, deps.resumesController.list.bind(deps.resumesController));
        typedFastify.get("/resumes/:id", { schema: getResumeSchema }, deps.resumesController.get.bind(deps.resumesController));
        typedFastify.post("/resumes", { schema: createResumeSchema }, deps.resumesController.create.bind(deps.resumesController));
        typedFastify.put("/resumes/:id", { schema: updateResumeSchema }, deps.resumesController.update.bind(deps.resumesController));
        typedFastify.delete("/resumes/:id", { schema: deleteResumeSchema }, deps.resumesController.delete.bind(deps.resumesController));

        // Settings de IA por usuário (protegidas)
        typedFastify.get("/settings", { schema: getSettingsSchema }, deps.settingsController.get.bind(deps.settingsController));
        typedFastify.put("/settings", { schema: updateSettingsSchema }, deps.settingsController.update.bind(deps.settingsController));
        typedFastify.post("/settings/test", { schema: testSettingsConnectionSchema }, deps.settingsController.testConnection.bind(deps.settingsController));
        typedFastify.post("/settings/models", { schema: listSettingsModelsSchema }, deps.settingsController.listModels.bind(deps.settingsController));
    };
}
