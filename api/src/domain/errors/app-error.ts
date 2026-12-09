export class ApplicationError extends Error {
    constructor(
        message: string,
        public code: string,
        public readonly statusCode = 500
    ) {
        super(message);
        this.name = this.constructor.name;
        Error.captureStackTrace(this, this.constructor);
    }
}

/** Alias conciso usado nas camadas mais internas. */
export const AppError = ApplicationError;
export type AppError = ApplicationError;
