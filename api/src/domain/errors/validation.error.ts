import { ApplicationError } from "./app-error";

export class ValidationError extends ApplicationError {
    constructor(message: string) {
        super(message, "VALIDATION_ERROR", 400);
    }
}

export class NotFoundError extends ApplicationError {
    constructor(message: string) {
        super(message, "NOT_FOUND", 404);
    }
}

export class InvalidFileUploadError extends ApplicationError {
    constructor(message: string, statusCode = 400) {
        super(message, "INVALID_FILE_UPLOAD", statusCode);
    }
}

export class UnprocessableResumeError extends ApplicationError {
    constructor(message: string) {
        super(message, "UNPROCESSABLE_RESUME", 422);
    }
}
