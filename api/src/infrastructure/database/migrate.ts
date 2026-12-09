import { existsSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import env from "../../config/env";
import type { AppDatabase } from "./client";

/**
 * Resolve a pasta de migrations no runtime (fonte ou bundle esbuild):
 * env DRIZZLE_MIGRATIONS_DIR → <cwd>/drizzle (dev local e imagem Docker, via `COPY api/ ./`).
 */
export function resolveMigrationsFolder(): string {
    const candidates = [
        env.DRIZZLE_MIGRATIONS_DIR,
        path.resolve(process.cwd(), "drizzle"),
        path.resolve(process.cwd(), "src/infrastructure/database/migrations")
    ].filter((candidate): candidate is string => Boolean(candidate));

    for (const candidate of candidates) {
        if (existsSync(path.join(candidate, "meta", "_journal.json"))) {
            return candidate;
        }
    }
    return candidates[0] ?? path.resolve(process.cwd(), "drizzle");
}

export async function runMigrations(db: AppDatabase): Promise<void> {
    await migrate(db, { migrationsFolder: resolveMigrationsFolder() });
}
