export interface IPasswordHasher {
    hash(password: string): Promise<string>;
    verify(password: string, storedHash: string): Promise<boolean>;
}

export interface AccessTokenClaims {
    sub: string;
    email: string;
    exp: number;
}

export interface IssuedRefreshToken {
    raw: string;
    hash: string;
    expiresAt: Date;
}

export interface ITokenService {
    issueAccessToken(user: { id: string; email: string }): string;
    verifyAccessToken(token: string): AccessTokenClaims;
    generateRefreshToken(): IssuedRefreshToken;
    hashRefreshToken(rawToken: string): string;
}

export interface EncryptedSecret {
    ciphertext: string;
    iv: string;
    authTag: string;
}

export interface ICryptoService {
    encrypt(plainText: string): EncryptedSecret;
    decrypt(secret: EncryptedSecret): string;
}
