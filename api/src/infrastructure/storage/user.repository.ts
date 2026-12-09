import { eq } from "drizzle-orm";
import type { AppDatabase } from "../database/client";
import { users } from "../database/schema";
import type { CreateUserInput, IUserRepository } from "../../domain/ports/user-repository.port";
import type { UserRecord } from "../../domain/users/user.types";

type UserRow = typeof users.$inferSelect;

function toRecord(row: UserRow): UserRecord {
    return {
        id: row.id,
        name: row.name,
        email: row.email,
        passwordHash: row.passwordHash,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt
    };
}

export class DrizzleUserRepository implements IUserRepository {
    constructor(private readonly db: AppDatabase) {}

    async create(input: CreateUserInput): Promise<UserRecord> {
        const [row] = await this.db.insert(users).values(input).returning();
        return toRecord(row);
    }

    async findByEmail(email: string): Promise<UserRecord | null> {
        const [row] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
        return row ? toRecord(row) : null;
    }

    async findById(id: string): Promise<UserRecord | null> {
        const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
        return row ? toRecord(row) : null;
    }
}
