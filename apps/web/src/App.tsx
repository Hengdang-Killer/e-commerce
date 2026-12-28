
import {
    Routes,
    Route,
    Link
} from "react-router-dom";

import Layout from "./components/Layout";

import ProtectedRoute from "./components/ProtectedRoute";

import AuthPage from "./pages/AuthPage";
import CatalogPage from "./pages/CatalogPage";
import ProductPage from "./pages/ProductPage";
import CartPage from "./pages/CartPage";
import OrdersPage from "./pages/OrdersPage";
import OrderDetailsPage from "./pages/OrderDetailsPage";
import NotificationsPage from "./pages/NotificationsPage";
import AdminPage from "./pages/AdminPage";

export default function App() {
    return (
        <Routes>
            <Route element={<Layout />}>
                <Route
                    index
                    element={<CatalogPage />}
                />

                <Route
                    path="products/:id"
                    element={<ProductPage />}
                />

                <Route
                    path="login"
                    element={
                        <AuthPage key="login" />
                    }
                />

                <Route
                    path="register"
                    element={
                        <AuthPage
                            key="register"
                            register
                        />
                    }
                />

                <Route
                    element={
                        <ProtectedRoute role="BUYER" />
                    }
                >
                    <Route
                        path="cart"
                        element={<CartPage />}
                    />

                    <Route
                        path="orders"
                        element={<OrdersPage />}
                    />

                    <Route
                        path="orders/:id"
                        element={<OrderDetailsPage />}
                    />
                </Route>

                <Route element={<ProtectedRoute />}>
                    <Route
                        path="notifications"
                        element={<NotificationsPage />}
                    />
                </Route>

                <Route
                    element={
                        <ProtectedRoute role="ADMIN" />
                    }
                >
                    <Route
                        path="admin"
                        element={<AdminPage />}
                    />
                </Route>

                <Route
                    path="*"
                    element={
                        <section className="empty-state">
                            <h1>404 — Page not found</h1>

                            <Link to="/">
                                Return to store
                            </Link>
                        </section>
                    }
                />
            </Route>
        </Routes>
    );
}
