/** Registro interno de usuário (inclui hash — nunca serializar em respostas). */
export interface UserRecord {
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    createdAt: Date;
    updatedAt: Date;
}

/** Usuário autenticado anexado à requisição (`request.user`). */
export interface AuthenticatedUser {
    id: string;
    email: string;
}

/** DTO público do usuário (datas ISO serializadas). */
export interface PublicUser {
    id: string;
    name: string;
    email: string;
    createdAt: string;
    updatedAt: string;
}

export function toPublicUser(user: UserRecord): PublicUser {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString()
    };
}
