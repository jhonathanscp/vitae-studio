import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import env from "../../config/env";
import { loggerConfig } from "../../shared/logger";
import { MAX_RESUME_FILE_SIZE_BYTES } from "../../infrastructure/parser/file-validator";
import { createRouter, type HttpDependencies } from "./router";
import { registerErrorHandler } from "./error-handler";

/** Monta o Fastify com plugins e rotas, sem escutar (usado por main e testes). */
export async function createHttpServer(deps: HttpDependencies): Promise<FastifyInstance> {
    const fastify = Fastify({ logger: loggerConfig });

    fastify.setValidatorCompiler(validatorCompiler);
    fastify.setSerializerCompiler(serializerCompiler);
    registerErrorHandler(fastify);

    await fastify.register(cors, {
        origin: true,
        credentials: true,
        methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    });

    await fastify.register(cookie);

    await fastify.register(multipart, {
        limits: { fileSize: MAX_RESUME_FILE_SIZE_BYTES, files: 1 }
    });

    await fastify.register(createRouter(deps));
    return fastify;
}

export async function startHttpServer(deps: HttpDependencies): Promise<FastifyInstance> {
    const fastify = await createHttpServer(deps);
    const address = await fastify.listen({ port: env.API_PORT, host: env.API_HOST });
    fastify.log.info(`Servidor HTTP executando no endereço: ${address}`);
    return fastify;
}
