
export interface CartEntry {
    productId: string;
    quantity: number;
}

export interface CartItem extends CartEntry {
    name: string | null;
    unitPrice: string | null;
    subtotal: string | null;
    availableStock: number;
    available: boolean;
}

export interface CartResponse {
    items: CartItem[];
    totalQuantity: number;
    totalAmount: string;
    currency: "INR";
    canCheckout: boolean;
}

export type CartOperation =
    | "ADD"
    | "SET"
    | "REMOVE";
