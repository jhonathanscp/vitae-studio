import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import env from "../../config/env";
import { logger } from "../../shared/logger";

export interface AppSecrets {
    jwtSecret: string;
    encryptionKeyHex: string;
}

interface SecretsFile {
    jwtSecret?: string;
    appEncryptionKey?: string;
}

/**
 * Zero-config: env tem precedência; o que faltar é gerado e persistido em
 * `RESOURCES_DIR/.secrets.json` (escrita atômica, modo 0600, merge com o existente).
 * Valores vindos do ambiente nunca são copiados para o arquivo.
 */
export function loadAppSecrets(resourcesDir: string): AppSecrets {
    const filePath = path.resolve(resourcesDir, ".secrets.json");
    const fromFile = readSecretsFile(filePath);

    const generatedJwt = !env.JWT_SECRET?.trim() && !fromFile.jwtSecret
        ? randomBytes(32).toString("hex")
        : undefined;
    const generatedKey = !env.APP_ENCRYPTION_KEY?.trim() && !fromFile.appEncryptionKey
        ? randomBytes(32).toString("hex")
        : undefined;

    if (generatedJwt || generatedKey) {
        const toPersist: SecretsFile = {
            ...(fromFile.jwtSecret ? { jwtSecret: fromFile.jwtSecret } : {}),
            ...(generatedJwt ? { jwtSecret: generatedJwt } : {}),
            ...(fromFile.appEncryptionKey ? { appEncryptionKey: fromFile.appEncryptionKey } : {}),
            ...(generatedKey ? { appEncryptionKey: generatedKey } : {})
        };
        persistSecretsFile(filePath, toPersist);
        logger.info("Segredos de aplicação gerados e persistidos no arquivo de recursos.");
    }

    return {
        jwtSecret: env.JWT_SECRET?.trim() || fromFile.jwtSecret || generatedJwt || "",
        encryptionKeyHex:
            env.APP_ENCRYPTION_KEY?.trim() || fromFile.appEncryptionKey || generatedKey || ""
    };
}

function readSecretsFile(filePath: string): SecretsFile {
    try {
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8")) as SecretsFile;
        return {
            ...(typeof parsed.jwtSecret === "string" && parsed.jwtSecret ? { jwtSecret: parsed.jwtSecret } : {}),
            ...(typeof parsed.appEncryptionKey === "string" && parsed.appEncryptionKey
                ? { appEncryptionKey: parsed.appEncryptionKey }
                : {})
        };
    } catch {
        return {};
    }
}

function persistSecretsFile(filePath: string, secrets: SecretsFile): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.tmp-${process.pid}`;
    fs.writeFileSync(tmpPath, JSON.stringify(secrets, null, 2), { encoding: "utf-8", mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
}
