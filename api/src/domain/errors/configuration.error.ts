import { ApplicationError } from "./app-error";

export class ConfigurationError extends ApplicationError {
    constructor(message: string) {
        super(message, "CONFIGURATION_ERROR", 500);
    }
}
