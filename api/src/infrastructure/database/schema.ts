import {
    boolean,
    index,
    jsonb,
    pgTable,
    text,
    timestamp,
    uuid
} from "drizzle-orm/pg-core";
import type { CVData, CuratedJobResume, StyleConfig } from "../../domain/resume/resume.types";

const timestamps = {
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
        .defaultNow()
        .notNull()
        .$onUpdate(() => new Date())
};

export const users = pgTable("users", {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    ...timestamps
});

export const refreshTokens = pgTable(
    "refresh_tokens",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        tokenHash: text("token_hash").notNull().unique(),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
        revokedAt: timestamp("revoked_at", { withTimezone: true }),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
    },
    (table) => [index("refresh_tokens_user_id_idx").on(table.userId)]
);

export const resumes = pgTable(
    "resumes",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        title: text("title").notNull(),
        isDefault: boolean("is_default").notNull().default(false),
        data: jsonb("data").$type<CVData>().notNull(),
        theme: jsonb("theme").$type<StyleConfig>().notNull(),
        savedJobs: jsonb("saved_jobs").$type<CuratedJobResume[]>().notNull().default([]),
        ...timestamps
    },
    (table) => [index("resumes_user_id_idx").on(table.userId)]
);

export const userAiConfigs = pgTable("user_ai_configs", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
        .notNull()
        .unique()
        .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    encryptedApiKey: text("encrypted_api_key").notNull(),
    iv: text("iv").notNull(),
    authTag: text("auth_tag").notNull(),
    baseUrl: text("base_url"),
    defaultModel: text("default_model"),
    ...timestamps
});
