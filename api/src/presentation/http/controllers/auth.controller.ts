import type { FastifyReply, FastifyRequest } from "fastify";
import type { GetCurrentUserUseCase } from "../../../application/use-cases/auth/get-current-user.use-case";
import type { LoginUserUseCase } from "../../../application/use-cases/auth/login-user.use-case";
import type { LogoutUserUseCase } from "../../../application/use-cases/auth/logout-user.use-case";
import type { RefreshTokenUseCase } from "../../../application/use-cases/auth/refresh-token.use-case";
import type { RegisterUserUseCase } from "../../../application/use-cases/auth/register-user.use-case";
import type { IssuedSession } from "../../../application/use-cases/auth/session.helper";
import { getRequestUserId } from "../hooks/authenticate";

export const REFRESH_COOKIE_NAME = "refreshToken";
const REFRESH_COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

interface RegisterBody { name: string; email: string; password: string }
interface LoginBody { email: string; password: string }

export class AuthController {
    constructor(
        private readonly registerUseCase: RegisterUserUseCase,
        private readonly loginUseCase: LoginUserUseCase,
        private readonly refreshUseCase: RefreshTokenUseCase,
        private readonly logoutUseCase: LogoutUserUseCase,
        private readonly getCurrentUserUseCase: GetCurrentUserUseCase,
        private readonly cookieSecure: boolean
    ) {}

    private setRefreshCookie(reply: FastifyReply, session: IssuedSession): void {
        reply.setCookie(REFRESH_COOKIE_NAME, session.refreshToken.raw, {
            httpOnly: true,
            path: "/",
            sameSite: "lax",
            secure: this.cookieSecure,
            maxAge: REFRESH_COOKIE_MAX_AGE_SECONDS
        });
    }

    private sessionBody(session: IssuedSession) {
        return { user: session.user, accessToken: session.accessToken };
    }

    async register(request: FastifyRequest<{ Body: RegisterBody }>, reply: FastifyReply) {
        const session = await this.registerUseCase.execute(request.body);
        this.setRefreshCookie(reply, session);
        return reply.status(201).send(this.sessionBody(session));
    }

    async login(request: FastifyRequest<{ Body: LoginBody }>, reply: FastifyReply) {
        const session = await this.loginUseCase.execute(request.body);
        this.setRefreshCookie(reply, session);
        return reply.status(200).send(this.sessionBody(session));
    }

    async refresh(request: FastifyRequest, reply: FastifyReply) {
        const raw = request.cookies?.[REFRESH_COOKIE_NAME];
        const session = await this.refreshUseCase.execute(raw ?? "");
        this.setRefreshCookie(reply, session);
        return reply.status(200).send(this.sessionBody(session));
    }

    async logout(request: FastifyRequest, reply: FastifyReply) {
        await this.logoutUseCase.execute(request.cookies?.[REFRESH_COOKIE_NAME]);
        reply.clearCookie(REFRESH_COOKIE_NAME, { path: "/" });
        return reply.status(204).send();
    }

    async me(request: FastifyRequest, reply: FastifyReply) {
        const user = await this.getCurrentUserUseCase.execute(getRequestUserId(request));
        return reply.status(200).send(user);
    }
}
