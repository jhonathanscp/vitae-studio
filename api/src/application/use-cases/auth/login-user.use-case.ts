import type { IRefreshTokenRepository } from "../../../domain/ports/refresh-token-repository.port";
import type { IPasswordHasher, ITokenService } from "../../../domain/ports/security.port";
import type { IUserRepository } from "../../../domain/ports/user-repository.port";
import { UnauthorizedError } from "../../../domain/errors/auth.error";
import { issueSession, type IssuedSession } from "./session.helper";

export interface LoginUserInput {
    email: string;
    password: string;
}

export class LoginUserUseCase {
    constructor(
        private readonly users: IUserRepository,
        private readonly refreshTokens: IRefreshTokenRepository,
        private readonly hasher: IPasswordHasher,
        private readonly tokens: ITokenService
    ) {}

    async execute(input: LoginUserInput): Promise<IssuedSession> {
        const email = input.email.trim().toLowerCase();
        const user = await this.users.findByEmail(email);

        if (!user) {
            // Hash dummy (mesmo custo de scrypt) para não vazar existência da conta por timing.
            await this.hasher.hash(input.password);
            throw new UnauthorizedError("Credenciais inválidas.");
        }

        const passwordOk = await this.hasher.verify(input.password, user.passwordHash);
        if (!passwordOk) {
            throw new UnauthorizedError("Credenciais inválidas.");
        }

        return issueSession({ tokens: this.tokens, refreshTokens: this.refreshTokens }, user);
    }
}
