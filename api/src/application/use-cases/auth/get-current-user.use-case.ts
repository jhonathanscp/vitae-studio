import type { IUserRepository } from "../../../domain/ports/user-repository.port";
import { UnauthorizedError } from "../../../domain/errors/auth.error";
import { toPublicUser, type PublicUser } from "../../../domain/users/user.types";

export class GetCurrentUserUseCase {
    constructor(private readonly users: IUserRepository) {}

    async execute(userId: string): Promise<PublicUser> {
        const user = await this.users.findById(userId);
        if (!user) {
            throw new UnauthorizedError("Usuário não encontrado.");
        }
        return toPublicUser(user);
    }
}
