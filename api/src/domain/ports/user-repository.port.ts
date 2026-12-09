import type { UserRecord } from "../users/user.types";

export interface CreateUserInput {
    name: string;
    email: string;
    passwordHash: string;
}

export interface IUserRepository {
    create(input: CreateUserInput): Promise<UserRecord>;
    findByEmail(email: string): Promise<UserRecord | null>;
    findById(id: string): Promise<UserRecord | null>;
}
