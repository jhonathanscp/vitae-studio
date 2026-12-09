import { describe, it, expect } from "vitest";
import {
    InMemoryAiConfigRepository,
    InMemoryRefreshTokenRepository,
    InMemoryResumeRepository,
    InMemoryUserRepository,
    StubLegacyAiSettingsSource
} from "../../../infrastructure/testing/in-memory-repositories";
import { PasswordHasher } from "../../../infrastructure/security/password-hasher";
import { TokenService } from "../../../infrastructure/security/token.service";
import { RegisterUserUseCase } from "./register-user.use-case";
import { LoginUserUseCase } from "./login-user.use-case";
import { RefreshTokenUseCase } from "./refresh-token.use-case";
import { LogoutUserUseCase } from "./logout-user.use-case";
import { GetCurrentUserUseCase } from "./get-current-user.use-case";
import type { AppSettings } from "../../../domain/ai/ai-config.types";

const LEGACY_SETTINGS: AppSettings = {
    provider: "openai-compatible",
    apiKey: "sk-legacy-key",
    model: "legacy-model",
    baseUrl: "http://localhost:20128/v1",
    updatedAt: 0
};

function makeStack(legacy: AppSettings | null = null) {
    const users = new InMemoryUserRepository();
    const resumes = new InMemoryResumeRepository();
    const refreshTokens = new InMemoryRefreshTokenRepository();
    const aiConfigs = new InMemoryAiConfigRepository();
    const legacySource = new StubLegacyAiSettingsSource(legacy);
    const hasher = new PasswordHasher();
    const tokens = new TokenService("test-jwt-secret-at-least-32-chars");

    return {
        users,
        resumes,
        refreshTokens,
        aiConfigs,
        legacySource,
        hasher,
        tokens,
        register: new RegisterUserUseCase(users, resumes, refreshTokens, hasher, tokens, aiConfigs, legacySource),
        login: new LoginUserUseCase(users, refreshTokens, hasher, tokens),
        refresh: new RefreshTokenUseCase(users, refreshTokens, tokens),
        logout: new LogoutUserUseCase(refreshTokens, tokens),
        getCurrent: new GetCurrentUserUseCase(users)
    };
}

describe("Auth use-cases", () => {
    it("registers user, creates default resume and issues a valid access token", async () => {
        const stack = makeStack();
        const session = await stack.register.execute({
            name: " Maria ",
            email: " Maria@Test.dev ",
            password: "supersecret123"
        });

        expect(session.user.email).toBe("maria@test.dev");
        expect(session.user.name).toBe("Maria");
        expect(session.accessToken).toBeTruthy();
        expect(stack.tokens.verifyAccessToken(session.accessToken).sub).toBe(session.user.id);

        const resumes = await stack.resumes.listByUser(session.user.id);
        expect(resumes).toHaveLength(1);
        expect(resumes[0].isDefault).toBe(true);
        expect(resumes[0].title).toBe("Currículo principal");

        const current = await stack.getCurrent.execute(session.user.id);
        expect(current.email).toBe("maria@test.dev");
    });

    it("rejects duplicate e-mail and short passwords", async () => {
        const stack = makeStack();
        await stack.register.execute({ name: "Ana", email: "ana@test.dev", password: "supersecret123" });
        await expect(
            stack.register.execute({ name: "Outra", email: "ANA@test.dev", password: "supersecret123" })
        ).rejects.toThrow(/já está cadastrado/);
        await expect(
            stack.register.execute({ name: "Bob", email: "bob@test.dev", password: "curta" })
        ).rejects.toThrow(/no mínimo 8/);
    });

    it("imports legacy settings only for the first registered user and clears the legacy file", async () => {
        const stack = makeStack(LEGACY_SETTINGS);

        const first = await stack.register.execute({ name: "Um", email: "um@test.dev", password: "supersecret123" });
        expect(stack.legacySource.cleared).toBe(true);
        const imported = await stack.aiConfigs.getSettings(first.user.id);
        expect(imported?.apiKey).toBe("sk-legacy-key");
        expect(imported?.provider).toBe("openai-compatible");

        const second = await stack.register.execute({ name: "Dois", email: "dois@test.dev", password: "supersecret123" });
        expect(await stack.aiConfigs.getSettings(second.user.id)).toBeNull();
    });

    it("logs in with correct credentials and rejects wrong ones generically", async () => {
        const stack = makeStack();
        await stack.register.execute({ name: "Ana", email: "ana@test.dev", password: "supersecret123" });

        const session = await stack.login.execute({ email: "ana@test.dev", password: "supersecret123" });
        expect(session.user.email).toBe("ana@test.dev");

        await expect(stack.login.execute({ email: "ana@test.dev", password: "erradissima1" }))
            .rejects.toThrow(/Credenciais inválidas/);
        await expect(stack.login.execute({ email: "ninguem@test.dev", password: "supersecret123" }))
            .rejects.toThrow(/Credenciais inválidas/);
    });

    it("rotates refresh tokens and revokes everything on reuse of a revoked token", async () => {
        const stack = makeStack();
        const first = await stack.register.execute({ name: "Ana", email: "ana@test.dev", password: "supersecret123" });

        const second = await stack.refresh.execute(first.refreshToken.raw);
        expect(second.refreshToken.raw).not.toBe(first.refreshToken.raw);

        // Reuso do token antigo (já rotacionado) → revoga todas as sessões
        await expect(stack.refresh.execute(first.refreshToken.raw)).rejects.toThrow(/Sessão revogada/);
        await expect(stack.refresh.execute(second.refreshToken.raw)).rejects.toThrow(/Sessão revogada/);
    });

    it("rejects expired/unknown refresh tokens and logout revokes the presented token", async () => {
        const stack = makeStack();
        const session = await stack.register.execute({ name: "Ana", email: "ana@test.dev", password: "supersecret123" });

        await expect(stack.refresh.execute("token-que-nao-existe")).rejects.toThrow(/inválido/);

        await stack.logout.execute(session.refreshToken.raw);
        await expect(stack.refresh.execute(session.refreshToken.raw)).rejects.toThrow(/Sessão revogada/);
        await expect(stack.logout.execute(undefined)).resolves.toBeUndefined();
    });
});
