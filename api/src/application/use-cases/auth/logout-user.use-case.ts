import type { IRefreshTokenRepository } from "../../../domain/ports/refresh-token-repository.port";
import type { ITokenService } from "../../../domain/ports/security.port";

/** Revoga o refresh token apresentado (se existir). Idempotente. */
export class LogoutUserUseCase {
    constructor(
        private readonly refreshTokens: IRefreshTokenRepository,
        private readonly tokens: ITokenService
    ) {}

    async execute(rawRefreshToken: string | undefined): Promise<void> {
        if (!rawRefreshToken) return;
        const stored = await this.refreshTokens.findByTokenHash(this.tokens.hashRefreshToken(rawRefreshToken));
        if (stored && !stored.revokedAt) {
            await this.refreshTokens.revokeById(stored.id, new Date());
        }
    }
}
