import { createContext } from "react";
import type { PublicUser } from "../../../types/user.types";

export interface AuthContextValue {
    user: PublicUser | null;
    isLoading: boolean;
    login: (email: string, password: string) => Promise<void>;
    register: (name: string, email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
