import { ApplicationError } from "./app-error";

export class UnauthorizedError extends ApplicationError {
    constructor(message = "Não autorizado.") {
        super(message, "UNAUTHORIZED", 401);
    }
}

export class ForbiddenError extends ApplicationError {
    constructor(message = "Acesso negado.") {
        super(message, "FORBIDDEN", 403);
    }
}

export class ConflictError extends ApplicationError {
    constructor(message: string) {
        super(message, "CONFLICT", 409);
    }
}
