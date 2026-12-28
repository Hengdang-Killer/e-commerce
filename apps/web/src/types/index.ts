
export type UserRole = "BUYER" | "ADMIN";

export interface User {
    id: string;
    email: string;
    role: UserRole;
    createdAt: string;
}

export interface AuthResponse {
    user: User;
    accessToken: string;
}

export interface ApiResponse<T> {
    success: boolean;
    message?: string;
    data: T;
}

export interface Pagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage?: boolean;
}

export interface Product {
    id: string;
    name: string;
    description: string | null;
    price: string;
    stock: number;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface ProductFilters {
    page?: number;
    limit?: number;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    sortBy?: "price" | "createdAt" | "name";
    sortOrder?: "asc" | "desc";
    inStock?: "true" | "false";
}

export interface ProductList {
    products: Product[];
    pagination: Pagination;
}

export interface ProductInput {
    name: string;
    description?: string | null;
    price: number;
}

export interface CartItem {
    productId: string;
    quantity: number;
    name: string | null;
    unitPrice: string | null;
    subtotal: string | null;
    availableStock: number;
    available: boolean;
}

export interface Cart {
    items: CartItem[];
    totalQuantity: number;
    totalAmount: string;
    currency: "INR";
    canCheckout: boolean;
}

export interface OrderItemInput {
    productId: string;
    quantity: number;
}

export type OrderStatus =
    | "PENDING"
    | "CONFIRMED"
    | "PROCESSING"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED"
    | "FAILED";

export interface OrderItem
    extends OrderItemInput {
    id: string;
    unitPrice: string;
    subtotal: string;
}

export interface Reservation {
    productId: string;
    quantity: number;

    status:
    | "ACTIVE"
    | "CONFIRMED"
    | "RELEASED";

    expiresAt: string | null;
}

export interface Order {
    id: string;
    status: OrderStatus;
    totalAmount: string;
    currency: "INR";
    createdAt: string;
    updatedAt: string;
    confirmedAt: string | null;
    cancelledAt: string | null;
    items: OrderItem[];
    reservations: Reservation[];
}

export interface OrderList {
    orders: Order[];
    pagination: Pagination;
}

export interface Notification {
    id: string;
    eventId: string;
    orderId: string;
    type: string;
    title: string;
    message: string;
    readAt: string | null;
    createdAt: string;
}

export interface NotificationList {
    notifications: Notification[];
    unreadCount: number;
    pagination: Pagination;
}
