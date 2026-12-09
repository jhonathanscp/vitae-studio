import type { IAiConfigRepository } from "../../../domain/ports/ai-config-repository.port";
import type { ILegacyAiSettingsSource } from "../../../domain/ports/legacy-ai-settings.port";
import type { IRefreshTokenRepository } from "../../../domain/ports/refresh-token-repository.port";
import type { IResumeRepository } from "../../../domain/ports/resume-repository.port";
import type { IPasswordHasher, ITokenService } from "../../../domain/ports/security.port";
import type { IUserRepository } from "../../../domain/ports/user-repository.port";
import { ConflictError } from "../../../domain/errors/auth.error";
import { ValidationError } from "../../../domain/errors/validation.error";
import { EMPTY_RESUME_DATA } from "../../../domain/resumes/user-resume.types";
import { issueSession, type IssuedSession } from "./session.helper";

export interface RegisterUserInput {
    name: string;
    email: string;
    password: string;
}

export class RegisterUserUseCase {
    constructor(
        private readonly users: IUserRepository,
        private readonly resumes: IResumeRepository,
        private readonly refreshTokens: IRefreshTokenRepository,
        private readonly hasher: IPasswordHasher,
        private readonly tokens: ITokenService,
        private readonly aiConfigs: IAiConfigRepository,
        private readonly legacySource: ILegacyAiSettingsSource | null
    ) {}

    async execute(input: RegisterUserInput): Promise<IssuedSession> {
        const name = input.name.trim();
        const email = input.email.trim().toLowerCase();
        if (!name) throw new ValidationError("O nome é obrigatório.");
        if (input.password.length < 8) {
            throw new ValidationError("A senha deve ter no mínimo 8 caracteres.");
        }
        if (await this.users.findByEmail(email)) {
            throw new ConflictError("Este e-mail já está cadastrado.");
        }

        const passwordHash = await this.hasher.hash(input.password);
        const user = await this.users.create({ name, email, passwordHash });

        await this.resumes.create({
            userId: user.id,
            title: "Currículo principal",
            isDefault: true,
            data: structuredClone(EMPTY_RESUME_DATA),
            theme: EMPTY_RESUME_DATA.style,
            savedJobs: []
        });

        await this.importLegacySettingsOnce(user.id);
        return issueSession({ tokens: this.tokens, refreshTokens: this.refreshTokens }, user);
    }

    /** Migração única do settings.json global para a config do novo usuário. */
    private async importLegacySettingsOnce(userId: string): Promise<void> {
        if (!this.legacySource) return;
        const legacy = await this.legacySource.getLegacySettings();
        if (!legacy) return;
        if (await this.aiConfigs.getSettings(userId)) return;
        await this.aiConfigs.saveSettings(userId, legacy);
        await this.legacySource.clearLegacySettings();
    }
}
