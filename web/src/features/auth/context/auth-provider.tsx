import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
    refreshAccessToken,
    setAccessToken,
    setOnSessionExpired
} from "../../../services/http-client";
import * as authService from "../services/auth.service";
import { AuthContext } from "./auth-context";
import type { PublicUser } from "../../../types/user.types";

export function AuthProvider({ children }: { children?: ReactNode }) {
    const [user, setUser] = useState<PublicUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        setOnSessionExpired(() => setUser(null));
        let cancelled = false;

        void (async () => {
            const session = await refreshAccessToken();
            if (!cancelled) {
                setUser(session?.user ?? null);
                setIsLoading(false);
            }
        })();

        return () => {
            cancelled = true;
            setOnSessionExpired(null);
        };
    }, []);

    const login = useCallback(async (email: string, password: string) => {
        const result = await authService.login(email, password);
        if (result.err) throw new Error(result.err.message);
        setUser(result.data.user);
    }, []);

    const register = useCallback(async (name: string, email: string, password: string) => {
        const result = await authService.register(name, email, password);
        if (result.err) throw new Error(result.err.message);
        setUser(result.data.user);
    }, []);

    const logout = useCallback(async () => {
        await authService.logout();
        setAccessToken(null);
        setUser(null);
    }, []);

    const value = useMemo(
        () => ({ user, isLoading, login, register, logout }),
        [user, isLoading, login, register, logout]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
