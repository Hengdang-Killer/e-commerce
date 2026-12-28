
import { create } from "zustand";

import type {
    AuthResponse,
    User
} from "../types";

interface AuthState {
    user: User | null;
    accessToken: string | null;

    setSession(
        session: AuthResponse
    ): void;

    clearSession(): void;
}

export const useAuthStore =
    create<AuthState>(set => ({
        user: null,
        accessToken: null,

        setSession: session => {
            set({
                user: session.user,
                accessToken: session.accessToken
            });
        },

        clearSession: () => {
            set({
                user: null,
                accessToken: null
            });
        }
    }));
