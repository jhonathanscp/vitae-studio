import type { FastifySchema } from "fastify";
import { z } from "zod";
import {
    cvSchema,
    curationResultSchema,
    styleConfigSchema
} from "../../../application/schemas/cv.schema";

const jobTargetSchema = z.object({
    id: z.string(),
    roleTitle: z.string(),
    company: z.string().optional(),
    jobDescription: z.string(),
    createdAt: z.number()
});

const curatedJobSchema = z.object({
    job: jobTargetSchema,
    curation: curationResultSchema,
    cv: cvSchema.optional()
});

export const resumeResponseSchema = z.object({
    id: z.string().uuid(),
    userId: z.string().uuid(),
    title: z.string(),
    isDefault: z.boolean(),
    data: cvSchema,
    theme: styleConfigSchema,
    savedJobs: z.array(curatedJobSchema),
    createdAt: z.date(),
    updatedAt: z.date()
});

const errorResponse = z.object({ error: z.string() });
const resumeIdParams = z.object({ id: z.string().uuid("ID precisa ser um UUID válido") });
const saveResumeBody = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    data: cvSchema,
    savedJobs: z.array(curatedJobSchema).optional()
});

export const listResumesSchema: FastifySchema = {
    response: { 200: z.array(resumeResponseSchema), 401: errorResponse }
};

export const getResumeSchema: FastifySchema = {
    params: resumeIdParams,
    response: { 200: resumeResponseSchema, 401: errorResponse, 404: errorResponse }
};

export const createResumeSchema: FastifySchema = {
    body: saveResumeBody,
    response: { 201: resumeResponseSchema, 401: errorResponse }
};

export const updateResumeSchema: FastifySchema = {
    params: resumeIdParams,
    body: saveResumeBody,
    response: { 200: resumeResponseSchema, 401: errorResponse, 404: errorResponse }
};

export const deleteResumeSchema: FastifySchema = {
    params: resumeIdParams,
    response: { 401: errorResponse, 404: errorResponse }
};
