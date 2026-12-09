import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { IPasswordHasher } from "../../domain/ports/security.port";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

function scryptAsync(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        scrypt(password, salt, keylen, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P }, (err, derived) => {
            if (err) reject(err);
            else resolve(derived);
        });
    });
}

/** Hash de senha com scrypt (salt aleatório por senha) e comparação em tempo constante. */
export class PasswordHasher implements IPasswordHasher {
    async hash(password: string): Promise<string> {
        const salt = randomBytes(SALT_LENGTH);
        const derived = await scryptAsync(password, salt, KEY_LENGTH);
        return [
            "scrypt",
            String(SCRYPT_N),
            String(SCRYPT_R),
            String(SCRYPT_P),
            salt.toString("base64"),
            derived.toString("base64")
        ].join("$");
    }

    async verify(password: string, storedHash: string): Promise<boolean> {
        const parts = storedHash.split("$");
        if (parts.length !== 6 || parts[0] !== "scrypt") return false;

        const salt = Buffer.from(parts[4], "base64");
        const expected = Buffer.from(parts[5], "base64");
        if (salt.length === 0 || expected.length === 0) return false;

        const derived = await scryptAsync(password, salt, expected.length);
        return derived.length === expected.length && timingSafeEqual(derived, expected);
    }
}
