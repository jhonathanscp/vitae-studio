import type { FastifyReply, FastifyRequest } from "fastify";
import type { ITokenService } from "../../../domain/ports/security.port";
import { UnauthorizedError } from "../../../domain/errors/auth.error";

const PUBLIC_ROUTE_URLS = new Set(["/", "/auth/register", "/auth/login", "/auth/refresh"]);

/**
 * Hook global de autenticação: valida `Authorization: Bearer <accessToken>`
 * em todas as rotas exceto as públicas e injeta `request.user`.
 */
export function createAuthenticateHook(tokens: ITokenService) {
    return async (request: FastifyRequest): Promise<void> => {
        const routeUrl = request.routeOptions?.url ?? request.url.split("?")[0];
        if (PUBLIC_ROUTE_URLS.has(routeUrl)) {
            return;
        }

        const header = request.headers.authorization;
        if (!header?.startsWith("Bearer ")) {
            throw new UnauthorizedError("Token de acesso ausente ou inválido.");
        }
        const claims = tokens.verifyAccessToken(header.slice("Bearer ".length).trim());
        request.user = { id: claims.sub, email: claims.email };
    };
}

export function getRequestUserId(request: FastifyRequest): string {
    if (!request.user) {
        throw new UnauthorizedError("Token de acesso ausente ou inválido.");
    }
    return request.user.id;
}

export type AuthenticateHook = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
