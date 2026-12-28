
import type {
    OrderItemInput
} from "../types";

export interface CheckoutAttempt {
    key: string;
    items: OrderItemInput[];
}

export function normalizeItems(
    items: OrderItemInput[]
): OrderItemInput[] {
    const quantities = new Map<string, number>();

    for (const item of items) {
        const id =
            item.productId.toLowerCase();

        quantities.set(
            id,
            (quantities.get(id) ?? 0) +
            item.quantity
        );
    }

    return Array.from(
        quantities,

        ([productId, quantity]) => ({
            productId,
            quantity
        })
    ).sort((a, b) =>
        a.productId < b.productId
            ? -1
            : a.productId > b.productId
                ? 1
                : 0
    );
}

export function sameItems(
    first: OrderItemInput[],
    second: OrderItemInput[]
): boolean {
    return JSON.stringify(
        normalizeItems(first)
    ) === JSON.stringify(
        normalizeItems(second)
    );
}

export class CheckoutAttemptStore {
    constructor(
        private readonly storage: Storage,

        private readonly createKey:
            () => string =
            () => crypto.randomUUID()
    ) { }

    private storageKey(
        userId: string
    ): string {
        return `ecommerce:checkout:${userId}`;
    }

    get(
        userId: string
    ): CheckoutAttempt | null {
        const raw =
            this.storage.getItem(
                this.storageKey(userId)
            );

        if (!raw) {
            return null;
        }

        const parsed =
            JSON.parse(raw) as CheckoutAttempt;

        if (
            typeof parsed.key !== "string" ||
            !Array.isArray(parsed.items)
        ) {
            throw new Error(
                "Invalid saved checkout attempt"
            );
        }

        return parsed;
    }

    begin(
        userId: string,
        items: OrderItemInput[]
    ): CheckoutAttempt {
        const existing = this.get(userId);

        if (existing) {
            return existing;
        }

        const attempt: CheckoutAttempt = {
            key: this.createKey(),
            items: normalizeItems(items)
        };

        this.storage.setItem(
            this.storageKey(userId),
            JSON.stringify(attempt)
        );

        return attempt;
    }

    complete(
        userId: string,
        key: string
    ): void {
        const existing = this.get(userId);

        if (existing?.key === key) {
            this.storage.removeItem(
                this.storageKey(userId)
            );
        }
    }
}

export function getCheckoutAttempts() {
    return new CheckoutAttemptStore(
        window.localStorage
    );
}