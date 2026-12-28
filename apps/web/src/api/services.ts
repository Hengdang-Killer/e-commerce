
import {
    ApiClient,
    apiClient
} from "./client";

import type {
    AuthResponse,
    User,
    Product,
    ProductInput,
    ProductFilters,
    ProductList,
    Cart,
    Order,
    OrderItemInput,
    OrderList,
    Notification,
    NotificationList
} from "../types";

class AuthApi {
    constructor(
        private readonly client: ApiClient
    ) { }

    register(email: string, password: string) {
        return this.client.post<AuthResponse>(
            "/auth/register",
            { email, password }
        );
    }

    login(email: string, password: string) {
        return this.client.post<AuthResponse>(
            "/auth/login",
            { email, password }
        );
    }

    profile() {
        return this.client.get<User>(
            "/auth/me"
        );
    }
}

class ProductApi {
    constructor(
        private readonly client: ApiClient
    ) { }

    list(filters: ProductFilters = {}) {
        return this.client.get<ProductList>(
            "/products",
            { params: filters }
        );
    }

    get(id: string) {
        return this.client.get<Product>(
            `/products/${id}`
        );
    }

    create(
        input: ProductInput & { stock: number }
    ) {
        return this.client.post<Product>(
            "/products",
            input
        );
    }

    update(
        id: string,
        input: Partial<ProductInput> & {
            isActive?: boolean;
        }
    ) {
        return this.client.patch<Product>(
            `/products/${id}`,
            input
        );
    }

    updateStock(
        id: string,
        stock: number,
        expectedStock: number
    ) {
        return this.client.patch<Product>(
            `/products/${id}/stock`,
            {
                stock,
                expectedStock
            }
        );
    }

    listAdmin(filters: {
        page: number;
        limit?: number;
        search?: string;
        status?: "all" | "active" | "inactive";
    }) {
        return this.client.get<ProductList>(
            "/admin/products",
            { params: filters }
        );
    }

    deactivate(id: string) {
        return this.client.delete<Product>(
            `/products/${id}`
        );
    }
}

class CartApi {
    constructor(
        private readonly client: ApiClient
    ) { }

    get() {
        return this.client.get<Cart>("/cart");
    }

    add(
        productId: string,
        quantity: number
    ) {
        return this.client.post<Cart>(
            "/cart/items",
            { productId, quantity }
        );
    }

    update(
        productId: string,
        quantity: number
    ) {
        return this.client.patch<Cart>(
            `/cart/items/${productId}`,
            { quantity }
        );
    }

    remove(productId: string) {
        return this.client.delete<Cart>(
            `/cart/items/${productId}`
        );
    }

    clear() {
        return this.client.delete<void>("/cart");
    }
}

class OrderApi {
    constructor(
        private readonly client: ApiClient
    ) { }

    create(
        items: OrderItemInput[],
        idempotencyKey: string
    ) {
        return this.client.post<Order>(
            "/orders",
            { items },

            {
                headers: {
                    "Idempotency-Key":
                        idempotencyKey
                }
            }
        );
    }

    list(page = 1, limit = 10) {
        return this.client.get<OrderList>(
            "/orders",
            { params: { page, limit } }
        );
    }

    get(id: string) {
        return this.client.get<Order>(
            `/orders/${id}`
        );
    }

    confirm(id: string) {
        return this.client.post<Order>(
            `/orders/${id}/confirm`
        );
    }

    cancel(id: string) {
        return this.client.post<Order>(
            `/orders/${id}/cancel`
        );
    }
}

class NotificationApi {
    constructor(
        private readonly client: ApiClient
    ) { }

    list(page = 1, limit = 10) {
        return this.client.get<NotificationList>(
            "/notifications",
            { params: { page, limit } }
        );
    }

    markRead(id: string) {
        return this.client.patch<Notification>(
            `/notifications/${id}/read`
        );
    }

    markAllRead() {
        return this.client.patch<{
            updated: number;
        }>("/notifications/read-all");
    }
}

export const authApi = new AuthApi(apiClient);

export const productApi =
    new ProductApi(apiClient);

export const cartApi = new CartApi(apiClient);

export const orderApi =
    new OrderApi(apiClient);

export const notificationApi =
    new NotificationApi(apiClient);
