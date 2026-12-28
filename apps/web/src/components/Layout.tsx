
import {
    Link,
    NavLink,
    Outlet,
    useNavigate
} from "react-router-dom";

import {
    Bell,
    ShoppingCart,
    Store,
    LogOut
} from "lucide-react";

import {
    useQuery,
    useQueryClient
} from "@tanstack/react-query";

import {
    useAuthStore
} from "../store/auth.store";

import {
    useRealtime
} from "../hooks/useRealtime";

import {
    cartApi,
    notificationApi
} from "../api/services";

export default function Layout() {
    const user =
        useAuthStore(state => state.user);

    const clearSession =
        useAuthStore(state => state.clearSession);

    const connected = useRealtime();

    const queryClient = useQueryClient();

    const navigate = useNavigate();

    const cart = useQuery({
        queryKey: [
            "private",
            user?.id,
            "cart"
        ],

        queryFn: () => cartApi.get(),

        enabled: user?.role === "BUYER"
    });

    const notifications = useQuery({
        queryKey: [
            "private",
            user?.id,
            "notifications",
            1
        ],

        queryFn: () =>
            notificationApi.list(1),

        enabled: !!user
    });

    async function logout() {
        await queryClient.cancelQueries({
            queryKey: ["private"]
        });

        clearSession();

        queryClient.removeQueries({
            queryKey: ["private"]
        });

        navigate("/");
    }

    return (
        <>
            <header className="header">
                <div className="nav-container">
                    <Link to="/" className="brand">
                        <Store size={25} />
                        commerce.
                    </Link>

                    <nav>
                        <NavLink to="/" end>
                            Products
                        </NavLink>

                        {user?.role === "BUYER" && (
                            <>
                                <NavLink to="/orders">
                                    Orders
                                </NavLink>

                                <NavLink to="/cart">
                                    <ShoppingCart size={18} />
                                    Cart ({cart.data?.totalQuantity ?? 0})
                                </NavLink>
                            </>
                        )}

                        {user?.role === "ADMIN" && (
                            <NavLink to="/admin">
                                Dashboard
                            </NavLink>
                        )}

                        {user ? (
                            <>
                                <NavLink to="/notifications">
                                    <Bell size={18} />

                                    {notifications.data
                                        ?.unreadCount ?? 0}
                                </NavLink>

                                <span
                                    className={
                                        connected
                                            ? "online"
                                            : "offline"
                                    }
                                    title={
                                        connected
                                            ? "Real-time connected"
                                            : "Real-time disconnected"
                                    }
                                />

                                <button
                                    className="nav-button"
                                    onClick={() => void logout()}
                                >
                                    <LogOut size={17} />
                                    Logout
                                </button>
                            </>
                        ) : (
                            <NavLink to="/login">
                                Sign in
                            </NavLink>
                        )}
                    </nav>
                </div>
            </header>

            <main className="container">
                <Outlet />
            </main>

            <footer>
                Commerce · E-commerce platform
            </footer>
        </>
    );
}
