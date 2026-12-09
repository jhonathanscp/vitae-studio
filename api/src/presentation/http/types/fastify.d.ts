import type { AuthenticatedUser } from "../../../domain/users/user.types";

declare module "fastify" {
    interface FastifyRequest {
        user?: AuthenticatedUser;
    }
}
