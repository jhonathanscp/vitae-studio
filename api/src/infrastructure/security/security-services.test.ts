import { describe, it, expect } from "vitest";
import { CryptoService } from "./crypto.service";
import { PasswordHasher } from "./password-hasher";
import { TokenService } from "./token.service";

const KEY_A = "11".repeat(32);
const KEY_B = "22".repeat(32);

describe("CryptoService (AES-256-GCM)", () => {
    it("encrypts and decrypts round-trip without exposing plaintext", () => {
        const crypto = new CryptoService(KEY_A);
        const encrypted = crypto.encrypt("sk-secret-key-123");
        expect(encrypted.ciphertext).not.toContain("sk-secret");
        expect(encrypted.iv).toHaveLength(24);
        expect(encrypted.authTag).toHaveLength(32);
        expect(crypto.decrypt(encrypted)).toBe("sk-secret-key-123");
    });

    it("produces different ciphertext for same plaintext (random IV)", () => {
        const crypto = new CryptoService(KEY_A);
        const a = crypto.encrypt("same-value");
        const b = crypto.encrypt("same-value");
        expect(a.ciphertext).not.toBe(b.ciphertext);
        expect(a.iv).not.toBe(b.iv);
    });

    it("fails decryption with wrong key or tampered ciphertext", () => {
        const crypto = new CryptoService(KEY_A);
        const encrypted = crypto.encrypt("segredo");
        expect(() => new CryptoService(KEY_B).decrypt(encrypted)).toThrow();
        expect(() =>
            crypto.decrypt({ ...encrypted, ciphertext: "00".repeat(7) })
        ).toThrow();
    });

    it("rejects malformed encryption keys", () => {
        expect(() => new CryptoService("not-a-key")).toThrow(/APP_ENCRYPTION_KEY/);
    });
});

describe("PasswordHasher (scrypt)", () => {
    const hasher = new PasswordHasher();

    it("hashes with salt (same password produces different hashes) and verifies", async () => {
        const hashA = await hasher.hash("supersecret123");
        const hashB = await hasher.hash("supersecret123");
        expect(hashA).not.toBe(hashB);
        expect(hashA).toContain("scrypt$16384$8$1$");
        expect(hashA).not.toContain("supersecret123");
        await expect(hasher.verify("supersecret123", hashA)).resolves.toBe(true);
        await expect(hasher.verify("supersecret123", hashB)).resolves.toBe(true);
    });

    it("rejects wrong passwords and malformed hashes", async () => {
        const hash = await hasher.hash("correta-12345");
        await expect(hasher.verify("errada-12345", hash)).resolves.toBe(false);
        await expect(hasher.verify("qualquer", "formato-invalido")).resolves.toBe(false);
    });
});

describe("TokenService (JWT access + refresh opaco)", () => {
    const tokens = new TokenService("test-jwt-secret-at-least-32-chars");

    it("issues and verifies access tokens with sub/email/exp", () => {
        const token = tokens.issueAccessToken({ id: "user-1", email: "a@test.dev" });
        const claims = tokens.verifyAccessToken(token);
        expect(claims.sub).toBe("user-1");
        expect(claims.email).toBe("a@test.dev");
        expect(claims.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
    });

    it("rejects tampered, malformed and foreign-signed tokens", () => {
        const token = tokens.issueAccessToken({ id: "user-1", email: "a@test.dev" });
        const [h, p, s] = token.split(".");
        expect(() => tokens.verifyAccessToken(`${h}.${p}.${s}x`)).toThrow(/inválido/);
        expect(() => tokens.verifyAccessToken("not-a-jwt")).toThrow(/inválido/);
        const foreign = new TokenService("another-secret-at-least-32-chars-long!!");
        expect(() => foreign.verifyAccessToken(token)).toThrow(/inválido/);
    });

    it("generates opaque refresh tokens whose hash is stable and distinct", () => {
        const issued = tokens.generateRefreshToken();
        expect(issued.raw).not.toBe(tokens.generateRefreshToken().raw);
        expect(tokens.hashRefreshToken(issued.raw)).toBe(issued.hash);
        expect(issued.hash).not.toBe(issued.raw);
        expect(issued.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });
});
