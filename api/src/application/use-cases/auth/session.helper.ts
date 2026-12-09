import type { IRefreshTokenRepository } from "../../../domain/ports/refresh-token-repository.port";
import type { ITokenService } from "../../../domain/ports/security.port";
import { toPublicUser, type PublicUser, type UserRecord } from "../../../domain/users/user.types";

export interface IssuedSession {
    user: PublicUser;
    accessToken: string;
    refreshToken: { raw: string; expiresAt: Date };
}

/** Emite par access+refresh (persistindo o hash do refresh) para o usuário. */
export async function issueSession(
    deps: { tokens: ITokenService; refreshTokens: IRefreshTokenRepository },
    user: UserRecord
): Promise<IssuedSession> {
    const refresh = deps.tokens.generateRefreshToken();
    await deps.refreshTokens.create({
        userId: user.id,
        tokenHash: refresh.hash,
        expiresAt: refresh.expiresAt
    });
    return {
        user: toPublicUser(user),
        accessToken: deps.tokens.issueAccessToken({ id: user.id, email: user.email }),
        refreshToken: { raw: refresh.raw, expiresAt: refresh.expiresAt }
    };
}
