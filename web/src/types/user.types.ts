export interface PublicUser {
    id: string;
    name: string;
    email: string;
    createdAt: string;
    updatedAt: string;
}

export interface AuthSessionResponse {
    user: PublicUser;
    accessToken: string;
}
