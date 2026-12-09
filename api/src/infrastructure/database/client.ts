import { Pool } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

export type AppDatabase = NodePgDatabase<typeof schema>;

export interface DatabaseConnection {
    pool: Pool;
    db: AppDatabase;
}

export function createDatabase(connectionString: string): DatabaseConnection {
    const pool = new Pool({ connectionString });
    const db = drizzle(pool, { schema });
    return { pool, db };
}
