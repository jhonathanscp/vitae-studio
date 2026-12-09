import { ApplicationError } from "./app-error";

export class ScrapingError extends ApplicationError {
    constructor(message: string) {
        super(message, "SCRAPING_FAILED", 502);
    }
}

export class LinkedInScrapingError extends ScrapingError {
    constructor(message: string) {
        super(message);
        this.code = "LINKEDIN_SCRAPING_FAILED";
    }
}
