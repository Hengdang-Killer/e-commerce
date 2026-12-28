
import {
    useEffect,
    useState
} from "react";

import {
    useQueryClient
} from "@tanstack/react-query";

import {
    io
} from "socket.io-client";

import {
    useAuthStore
} from "../store/auth.store";

export function useRealtime(): boolean {
    const token =
        useAuthStore(state => state.accessToken);

    const userId =
        useAuthStore(state => state.user?.id);

    const queryClient = useQueryClient();

    const [connected, setConnected] =
        useState(false);

    useEffect(() => {
        if (!token || !userId) {
            return;
        }

        const socket = io(
            import.meta.env.VITE_SOCKET_URL ||
            window.location.origin,

            {
                path:
                    import.meta.env.VITE_SOCKET_PATH ||
                    "/socket.io",

                transports: ["websocket"],

                auth: {
                    token
                },

                reconnection: true,
                reconnectionDelay: 1000,
                reconnectionDelayMax: 10000
            }
        );

        function synchronize() {
            void queryClient.invalidateQueries({
                queryKey: ["private", userId]
            });

            void queryClient.invalidateQueries({
                queryKey: ["products"]
            });
        }

        socket.on("socket.ready", () => {
            setConnected(true);

            synchronize();
        });

        socket.on("disconnect", () => {
            setConnected(false);
        });

        socket.on("connect_error", () => {
            setConnected(false);
        });

        socket.on(
            "notification.created",
            () => {
                void queryClient.invalidateQueries({
                    queryKey: [
                        "private",
                        userId,
                        "notifications"
                    ]
                });
            }
        );

        socket.on("order.updated", synchronize);

        socket.on("auth.expired", () => {
            if (
                useAuthStore.getState()
                    .accessToken === token
            ) {
                useAuthStore.getState()
                    .clearSession();
            }
        });

        return () => {
            socket.removeAllListeners();
            socket.disconnect();
            setConnected(false);
        };
    }, [token, userId, queryClient]);

    return !!token && connected;
}
