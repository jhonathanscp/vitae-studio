import { defineConfig } from "drizzle-kit";

export default defineConfig({
    schema: "./src/infrastructure/database/schema.ts",
    out: "./drizzle",
    dialect: "postgresql",
    dbCredentials: {
        url:
            process.env.DATABASE_URL ??
            "postgresql://vitae:vitae@127.0.0.1:5432/vitae_studio"
    }
});
