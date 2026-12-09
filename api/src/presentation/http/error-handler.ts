import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";
import { ApplicationError } from "../../domain/errors/app-error";

/** Error handler global: ApplicationError -> { error } c/ status próprio; demais -> 500 genérico. */
export function registerErrorHandler(fastify: FastifyInstance): void {
    fastify.setErrorHandler((error, request, reply) => {
        const code = (error as { code?: string }).code;

        if (code === "FST_REQ_FILE_TOO_LARGE") {
            return reply.status(413).send({ error: "O arquivo excede o tamanho máximo permitido de 5MB." });
        }

        if (error instanceof ApplicationError) {
            return reply.status(error.statusCode).send({ error: error.message });
        }

        if (error instanceof ZodError) {
            return reply.status(400).send({ error: error.issues[0]?.message || "Dados inválidos." });
        }

        if ((error as { validation?: unknown }).validation) {
            return reply.status(400).send({ error: (error as Error).message });
        }

        request.log.error(error);
        return reply.status(500).send({ error: "Ocorreu um erro interno no servidor." });
    });
}
