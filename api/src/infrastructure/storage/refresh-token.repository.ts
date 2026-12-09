import { and, eq, isNull } from "drizzle-orm";
import type { AppDatabase } from "../database/client";
import { refreshTokens } from "../database/schema";
import type {
    IRefreshTokenRepository,
    StoredRefreshToken
} from "../../domain/ports/refresh-token-repository.port";

type RefreshTokenRow = typeof refreshTokens.$inferSelect;

function toRecord(row: RefreshTokenRow): StoredRefreshToken {
    return {
        id: row.id,
        userId: row.userId,
        tokenHash: row.tokenHash,
        expiresAt: row.expiresAt,
        revokedAt: row.revokedAt,
        createdAt: row.createdAt
    };
}

export class DrizzleRefreshTokenRepository implements IRefreshTokenRepository {
    constructor(private readonly db: AppDatabase) {}

    async create(input: {
        userId: string;
        tokenHash: string;
        expiresAt: Date;
    }): Promise<StoredRefreshToken> {
        const [row] = await this.db.insert(refreshTokens).values(input).returning();
        return toRecord(row);
    }

    async findByTokenHash(tokenHash: string): Promise<StoredRefreshToken | null> {
        const [row] = await this.db
            .select()
            .from(refreshTokens)
            .where(eq(refreshTokens.tokenHash, tokenHash))
            .limit(1);
        return row ? toRecord(row) : null;
    }

    async revokeById(id: string, revokedAt: Date): Promise<void> {
        await this.db
            .update(refreshTokens)
            .set({ revokedAt })
            .where(eq(refreshTokens.id, id));
    }

    async revokeAllForUser(userId: string, revokedAt: Date): Promise<void> {
        await this.db
            .update(refreshTokens)
            .set({ revokedAt })
            .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    }
}
