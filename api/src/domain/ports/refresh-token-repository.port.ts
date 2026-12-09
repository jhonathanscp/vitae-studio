export interface StoredRefreshToken {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    createdAt: Date;
}

export interface IRefreshTokenRepository {
    create(input: { userId: string; tokenHash: string; expiresAt: Date }): Promise<StoredRefreshToken>;
    findByTokenHash(tokenHash: string): Promise<StoredRefreshToken | null>;
    revokeById(id: string, revokedAt: Date): Promise<void>;
    revokeAllForUser(userId: string, revokedAt: Date): Promise<void>;
}
