import Redis from "ioredis";
import env from "./config/env";
import { createDatabase, type DatabaseConnection } from "./infrastructure/database/client";
import { runMigrations } from "./infrastructure/database/migrate";
import { DrizzleUserRepository } from "./infrastructure/storage/user.repository";
import { DrizzleRefreshTokenRepository } from "./infrastructure/storage/refresh-token.repository";
import { DrizzleResumeRepository } from "./infrastructure/storage/resume.repository";
import { DrizzleUserAiConfigRepository } from "./infrastructure/storage/user-ai-config.repository";
import { LegacySettingsFileSource } from "./infrastructure/storage/legacy-settings.source";
import { RedisTaskRepository } from "./infrastructure/storage/task.repository";
import {
    InMemoryAiConfigRepository,
    InMemoryRefreshTokenRepository,
    InMemoryResumeRepository,
    InMemoryTaskRepository,
    InMemoryUserRepository,
    StubLegacyAiSettingsSource
} from "./infrastructure/testing/in-memory-repositories";
import { loadAppSecrets, type AppSecrets } from "./infrastructure/security/secrets-bootstrap";
import { CryptoService } from "./infrastructure/security/crypto.service";
import { PasswordHasher } from "./infrastructure/security/password-hasher";
import { TokenService } from "./infrastructure/security/token.service";
import { AiProviderFactory } from "./infrastructure/ai/ai-provider.factory";
import { LinkedinScraper } from "./infrastructure/scraper/linkedin.scraper";
import { QueueManager, type WorkerHandlers } from "./infrastructure/queue/queue.manager";
import { createLinkedinTailorHandler } from "./infrastructure/queue/workers/linkedin-tailor.worker";
import { createAiTailorHandler } from "./infrastructure/queue/workers/ai-tailor.worker";
import { ManageAiConfigUseCase } from "./application/use-cases/manage-ai-config.use-case";
import { TailorResumeFromTextUseCase } from "./application/use-cases/tailor-resume-from-text.use-case";
import { TailorResumeFromLinkedInUseCase } from "./application/use-cases/tailor-resume-from-linkedin.use-case";
import { ParseResumeUseCase } from "./application/use-cases/parse-resume.use-case";
import { TaskLifecycleService } from "./application/use-cases/task-lifecycle.service";
import { RegisterUserUseCase } from "./application/use-cases/auth/register-user.use-case";
import { LoginUserUseCase } from "./application/use-cases/auth/login-user.use-case";
import { RefreshTokenUseCase } from "./application/use-cases/auth/refresh-token.use-case";
import { LogoutUserUseCase } from "./application/use-cases/auth/logout-user.use-case";
import { GetCurrentUserUseCase } from "./application/use-cases/auth/get-current-user.use-case";
import {
    DeleteUserResumeUseCase,
    GetUserResumeUseCase,
    ListUserResumesUseCase,
    SaveUserResumeUseCase
} from "./application/use-cases/resumes/resume.use-cases";
import { TaskController } from "./presentation/http/controllers/task.controller";
import { SettingsController } from "./presentation/http/controllers/settings.controller";
import { AuthController } from "./presentation/http/controllers/auth.controller";
import { ResumesController } from "./presentation/http/controllers/resumes.controller";
import { createAuthenticateHook } from "./presentation/http/hooks/authenticate";
import type { HttpDependencies } from "./presentation/http/router";
import type { IAiConfigRepository } from "./domain/ports/ai-config-repository.port";
import type { ILegacyAiSettingsSource } from "./domain/ports/legacy-ai-settings.port";
import type { IUserRepository } from "./domain/ports/user-repository.port";
import type { IRefreshTokenRepository } from "./domain/ports/refresh-token-repository.port";
import type { IResumeRepository } from "./domain/ports/resume-repository.port";
import type { ITaskRepository } from "./domain/ports/task-repository.port";

export interface CompositionOptions {
    /** "database" (produção/dev com PG) ou "memory" (testes, sem PG). */
    dataMode?: "database" | "memory";
    /** Segredos injetados (testes); por padrão via bootstrap de env/arquivo. */
    secrets?: AppSecrets;
    legacySettingsSource?: ILegacyAiSettingsSource;
}

export interface AppComposition extends HttpDependencies {
    redis: Redis;
    queueManager: QueueManager;
    workerHandlers: WorkerHandlers;
    manageAiConfig: ManageAiConfigUseCase;
    aiConfigRepository: IAiConfigRepository;
    tailorFromText: TailorResumeFromTextUseCase;
    taskLifecycle: TaskLifecycleService;
    /** Roda as migrations do PostgreSQL (no-op no modo memória). Chamar antes de workers/HTTP. */
    initialize(): Promise<void>;
    shutdown(): Promise<void>;
}

/** Composition root: único lugar que conhece as implementações concretas. */
export function createComposition(options: CompositionOptions = {}): AppComposition {
    const dataMode = options.dataMode ?? "database";
    const secrets = options.secrets ?? loadAppSecrets(env.RESOURCES_DIR);

    const redis = new Redis({
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        maxRetriesPerRequest: null,
        // Modo memória (testes): não conectar — repositórios são em memória.
        lazyConnect: dataMode === "memory"
    });

    const crypto = new CryptoService(secrets.encryptionKeyHex);
    const tokens = new TokenService(secrets.jwtSecret);
    const hasher = new PasswordHasher();

    let database: DatabaseConnection | null = null;
    let userRepository: IUserRepository;
    let refreshTokenRepository: IRefreshTokenRepository;
    let resumeRepository: IResumeRepository;
    let aiConfigRepository: IAiConfigRepository;
    let legacySource: ILegacyAiSettingsSource;

    if (dataMode === "database") {
        database = createDatabase(env.DATABASE_URL);
        userRepository = new DrizzleUserRepository(database.db);
        refreshTokenRepository = new DrizzleRefreshTokenRepository(database.db);
        resumeRepository = new DrizzleResumeRepository(database.db);
        aiConfigRepository = new DrizzleUserAiConfigRepository(database.db, crypto);
        legacySource = options.legacySettingsSource ?? new LegacySettingsFileSource(env.RESOURCES_DIR);
    } else {
        userRepository = new InMemoryUserRepository();
        refreshTokenRepository = new InMemoryRefreshTokenRepository();
        resumeRepository = new InMemoryResumeRepository();
        aiConfigRepository = new InMemoryAiConfigRepository();
        legacySource = options.legacySettingsSource ?? new StubLegacyAiSettingsSource(null);
    }
    const taskRepository: ITaskRepository =
        dataMode === "database" ? new RedisTaskRepository(redis) : new InMemoryTaskRepository();

    const providerFactory = new AiProviderFactory();
    const manageAiConfig = new ManageAiConfigUseCase(aiConfigRepository, providerFactory);

    const queueManager = new QueueManager();
    const taskLifecycle = new TaskLifecycleService(taskRepository, queueManager);

    const tailorFromText = new TailorResumeFromTextUseCase(manageAiConfig, providerFactory);
    const scraper = new LinkedinScraper();
    const tailorFromLinkedIn = new TailorResumeFromLinkedInUseCase(scraper, tailorFromText);
    const parseResume = new ParseResumeUseCase(manageAiConfig, providerFactory);

    const workerHandlers: WorkerHandlers = {
        linkedin: createLinkedinTailorHandler({
            tasks: taskLifecycle,
            tailorFromLinkedIn,
            enqueuer: queueManager
        }),
        ai: createAiTailorHandler({
            tasks: taskLifecycle,
            tailorFromText,
            parseResume
        })
    };

    const registerUser = new RegisterUserUseCase(
        userRepository,
        resumeRepository,
        refreshTokenRepository,
        hasher,
        tokens,
        aiConfigRepository,
        legacySource
    );
    const loginUser = new LoginUserUseCase(userRepository, refreshTokenRepository, hasher, tokens);
    const refreshToken = new RefreshTokenUseCase(userRepository, refreshTokenRepository, tokens);
    const logoutUser = new LogoutUserUseCase(refreshTokenRepository, tokens);
    const getCurrentUser = new GetCurrentUserUseCase(userRepository);

    const listResumes = new ListUserResumesUseCase(resumeRepository);
    const getResume = new GetUserResumeUseCase(resumeRepository);
    const saveResume = new SaveUserResumeUseCase(resumeRepository);
    const deleteResume = new DeleteUserResumeUseCase(resumeRepository);

    const taskController = new TaskController(taskLifecycle);
    const settingsController = new SettingsController(manageAiConfig);
    const authController = new AuthController(
        registerUser,
        loginUser,
        refreshToken,
        logoutUser,
        getCurrentUser,
        env.COOKIE_SECURE
    );
    const resumesController = new ResumesController(listResumes, getResume, saveResume, deleteResume);
    const authenticate = createAuthenticateHook(tokens);

    const dbConnection = database;
    return {
        redis,
        queueManager,
        workerHandlers,
        manageAiConfig,
        aiConfigRepository,
        tailorFromText,
        taskLifecycle,
        taskController,
        settingsController,
        authController,
        resumesController,
        authenticate,
        async initialize(): Promise<void> {
            if (dbConnection) {
                await runMigrations(dbConnection.db);
            }
        },
        async shutdown(): Promise<void> {
            await queueManager.shutdown();
            await scraper.shutdown();
            if (redis.status === "wait") {
                redis.disconnect();
            } else {
                await redis.quit();
            }
            await dbConnection?.pool.end();
        }
    };
}
