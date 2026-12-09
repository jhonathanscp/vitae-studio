import type { FastifySchema } from "fastify";
import { z } from "zod";

export const publicUserSchema = z.object({
    id: z.string().uuid(),
    name: z.string(),
    email: z.string(),
    createdAt: z.string(),
    updatedAt: z.string()
});

const authSessionResponse = z.object({
    user: publicUserSchema,
    accessToken: z.string()
});

const errorResponse = z.object({ error: z.string() });

export const registerSchema: FastifySchema = {
    body: z.object({
        name: z.string().trim().min(2, "O nome deve ter no mínimo 2 caracteres.").max(120),
        email: z.email("Informe um e-mail válido."),
        password: z.string().min(8, "A senha deve ter no mínimo 8 caracteres.").max(128)
    }),
    response: {
        201: authSessionResponse,
        400: errorResponse,
        409: errorResponse
    }
};

export const loginSchema: FastifySchema = {
    body: z.object({
        email: z.email("Informe um e-mail válido."),
        password: z.string().min(1, "A senha é obrigatória.")
    }),
    response: {
        200: authSessionResponse,
        401: errorResponse
    }
};

export const refreshSchema: FastifySchema = {
    response: {
        200: authSessionResponse,
        401: errorResponse
    }
};

export const meSchema: FastifySchema = {
    response: {
        200: publicUserSchema,
        401: errorResponse
    }
};
