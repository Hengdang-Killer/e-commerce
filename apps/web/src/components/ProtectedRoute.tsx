
import {
    Navigate,
    Outlet,
    useLocation
} from "react-router-dom";

import {
    useAuthStore
} from "../store/auth.store";

import type {
    UserRole
} from "../types";

export default function ProtectedRoute({
    role
}: {
    role?: UserRole;
}) {
    const user =
        useAuthStore(state => state.user);

    const location = useLocation();

    if (!user) {
        return (
            <Navigate
                to="/login"
                state={{
                    from: location.pathname
                }}
                replace
            />
        );
    }

    if (role && user.role !== role) {
        return <Navigate to="/" replace />;
    }

    return <Outlet />;
}
