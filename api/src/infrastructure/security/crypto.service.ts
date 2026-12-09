import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { EncryptedSecret, ICryptoService } from "../../domain/ports/security.port";

/** AES-256-GCM para segredos em repouso (chaves de API dos provedores). */
export class CryptoService implements ICryptoService {
    private readonly key: Buffer;

    constructor(encryptionKey: string) {
        this.key = decodeEncryptionKey(encryptionKey);
    }

    encrypt(plainText: string): EncryptedSecret {
        const iv = randomBytes(12);
        const cipher = createCipheriv("aes-256-gcm", this.key, iv);
        const ciphertext = Buffer.concat([cipher.update(plainText, "utf-8"), cipher.final()]);
        return {
            ciphertext: ciphertext.toString("hex"),
            iv: iv.toString("hex"),
            authTag: cipher.getAuthTag().toString("hex")
        };
    }

    decrypt(secret: EncryptedSecret): string {
        const decipher = createDecipheriv(
            "aes-256-gcm",
            this.key,
            Buffer.from(secret.iv, "hex")
        );
        decipher.setAuthTag(Buffer.from(secret.authTag, "hex"));
        return Buffer.concat([
            decipher.update(Buffer.from(secret.ciphertext, "hex")),
            decipher.final()
        ]).toString("utf-8");
    }
}

export function decodeEncryptionKey(value: string): Buffer {
    const trimmed = value.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
        return Buffer.from(trimmed, "hex");
    }
    const asBase64 = Buffer.from(trimmed, "base64");
    if (asBase64.length === 32) {
        return asBase64;
    }
    throw new Error(
        "APP_ENCRYPTION_KEY inválida: use 64 caracteres hex (32 bytes) ou base64 de 32 bytes. " +
            "Remova a variável para gerar uma nova automaticamente."
    );
}
