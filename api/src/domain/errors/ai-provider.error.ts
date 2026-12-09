import { ApplicationError } from "./app-error";

export class AiProviderError extends ApplicationError {
    constructor(message: string, statusCode = 502) {
        super(message, "AI_PROVIDER_ERROR", statusCode);
    }
}

export class AiQuotaExhaustedError extends AiProviderError {
    constructor(message = "Limite de requisições do provedor de IA excedido (Quota Exhausted).") {
        super(message, 429);
        this.code = "AI_QUOTA_EXHAUSTED";
    }
}

export class AiInvalidResponseError extends AiProviderError {
    constructor(message: string) {
        super(message, 502);
        this.code = "AI_INVALID_RESPONSE";
    }
}
