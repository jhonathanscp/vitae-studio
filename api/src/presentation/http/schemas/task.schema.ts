import type { FastifySchema } from "fastify";
import { z } from "zod";
import {
    cvSchema,
    curationResultSchema,
    enrichedCVSchema
} from "../../../application/schemas/cv.schema";

const taskCreatedResponse = z.object({
    id: z.string(),
    status: z.string(),
    linkedinJobId: z.string(),
    enrichedCV: enrichedCVSchema.nullable(),
    curationResult: curationResultSchema.nullable().optional(),
    errorMessage: z.string().nullable(),
    updatedAt: z.number()
});

export const createTaskSchema: FastifySchema = {
    body: z.object({
        linkedinJobId: z.string().regex(/^\d+$/, "linkedinJobId deve ser o ID numérico da vaga do LinkedIn"),
        cv: cvSchema
    }),
    response: { 201: taskCreatedResponse }
};

export const curateTaskSchema: FastifySchema = {
    body: z.object({
        job: z.object({
            roleTitle: z.string().min(2, "Cargo alvo é obrigatório"),
            jobDescription: z.string().min(10, "Descrição da vaga deve ter no mínimo 10 caracteres"),
            company: z.string().optional()
        }),
        cv: cvSchema
    }),
    response: { 201: taskCreatedResponse }
};

export const getTaskSchema: FastifySchema = {
    params: z.object({
        id: z.string().uuid("ID precisa ser um UUID válido")
    }),
    response: {
        200: taskCreatedResponse,
        404: z.object({ error: z.string() })
    }
};

export const parseResumeTaskSchema: FastifySchema = {
    response: {
        201: taskCreatedResponse,
        400: z.object({ error: z.string() }),
        413: z.object({ error: z.string() }),
        415: z.object({ error: z.string() }),
        422: z.object({ error: z.string() }),
        500: z.object({ error: z.string() })
    }
};
