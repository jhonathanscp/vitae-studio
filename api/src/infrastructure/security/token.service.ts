import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type {
    AccessTokenClaims,
    IssuedRefreshToken,
    ITokenService
} from "../../domain/ports/security.port";
import { UnauthorizedError } from "../../domain/errors/auth.error";

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function base64UrlEncode(input: Buffer | string): string {
    return Buffer.from(input).toString("base64url");
}

/**
 * Access token JWT HS256 (15min) assinado com HMAC-SHA256 via node:crypto
 * e refresh token opaco (persistido apenas como hash SHA-256, 7 dias).
 */
export class TokenService implements ITokenService {
    constructor(private readonly jwtSecret: string) {
        if (jwtSecret.trim().length < 16) {
            throw new Error("JWT_SECRET inválido: mínimo de 16 caracteres esperado.");
        }
    }

    issueAccessToken(user: { id: string; email: string }): string {
        const nowSeconds = Math.floor(Date.now() / 1000);
        const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
        const payload = base64UrlEncode(
            JSON.stringify({
                sub: user.id,
                email: user.email,
                iat: nowSeconds,
                exp: nowSeconds + ACCESS_TOKEN_TTL_SECONDS
            })
        );
        const signature = this.sign(`${header}.${payload}`);
        return `${header}.${payload}.${signature}`;
    }

    verifyAccessToken(token: string): AccessTokenClaims {
        const parts = token.split(".");
        if (parts.length !== 3) {
            throw new UnauthorizedError("Token de acesso inválido.");
        }
        const [headerPart, payloadPart, signaturePart] = parts;

        const expected = Buffer.from(this.sign(`${headerPart}.${payloadPart}`));
        const provided = Buffer.from(signaturePart);
        if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
            throw new UnauthorizedError("Token de acesso inválido.");
        }

        let payload: unknown;
        try {
            payload = JSON.parse(Buffer.from(payloadPart, "base64url").toString("utf-8")) as unknown;
        } catch {
            throw new UnauthorizedError("Token de acesso inválido.");
        }

        const claims = payload as Partial<AccessTokenClaims>;
        if (typeof claims.sub !== "string" || typeof claims.email !== "string" || typeof claims.exp !== "number") {
            throw new UnauthorizedError("Token de acesso inválido.");
        }
        if (claims.exp <= Math.floor(Date.now() / 1000)) {
            throw new UnauthorizedError("Token de acesso expirado.");
        }
        return { sub: claims.sub, email: claims.email, exp: claims.exp };
    }

    generateRefreshToken(): IssuedRefreshToken {
        const raw = randomBytes(48).toString("base64url");
        return {
            raw,
            hash: this.hashRefreshToken(raw),
            expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS)
        };
    }

    hashRefreshToken(rawToken: string): string {
        return createHash("sha256").update(rawToken).digest("hex");
    }

    private sign(data: string): string {
        return createHmac("sha256", this.jwtSecret).update(data).digest("base64url");
    }
}
