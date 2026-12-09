import type { IRefreshTokenRepository } from "../../../domain/ports/refresh-token-repository.port";
import type { ITokenService } from "../../../domain/ports/security.port";
import type { IUserRepository } from "../../../domain/ports/user-repository.port";
import { UnauthorizedError } from "../../../domain/errors/auth.error";
import { issueSession, type IssuedSession } from "./session.helper";

/**
 * Rotação de refresh token: valida o hash no banco, revoga o anterior e emite novo par.
 * Reapresentação de token já revogado revoga **todos** os refresh tokens do usuário.
 */
export class RefreshTokenUseCase {
    constructor(
        private readonly users: IUserRepository,
        private readonly refreshTokens: IRefreshTokenRepository,
        private readonly tokens: ITokenService
    ) {}

    async execute(rawRefreshToken: string): Promise<IssuedSession> {
        if (!rawRefreshToken) {
            throw new UnauthorizedError("Refresh token ausente.");
        }

        const stored = await this.refreshTokens.findByTokenHash(this.tokens.hashRefreshToken(rawRefreshToken));
        if (!stored) {
            throw new UnauthorizedError("Refresh token inválido.");
        }

        const now = new Date();
        if (stored.revokedAt) {
            await this.refreshTokens.revokeAllForUser(stored.userId, now);
            throw new UnauthorizedError("Sessão revogada. Faça login novamente.");
        }
        if (stored.expiresAt <= now) {
            await this.refreshTokens.revokeById(stored.id, now);
            throw new UnauthorizedError("Refresh token expirado. Faça login novamente.");
        }

        const user = await this.users.findById(stored.userId);
        if (!user) {
            await this.refreshTokens.revokeAllForUser(stored.userId, now);
            throw new UnauthorizedError("Refresh token inválido.");
        }

        await this.refreshTokens.revokeById(stored.id, now);
        return issueSession({ tokens: this.tokens, refreshTokens: this.refreshTokens }, user);
    }
}
