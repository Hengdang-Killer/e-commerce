
import {
    describe,
    it,
    expect,
    beforeEach
} from "vitest";

import {
    CheckoutAttemptStore,
    normalizeItems,
    sameItems
} from "../src/utils/checkout";

class MemoryStorage implements Storage {
    private readonly values =
        new Map<string, string>();

    get length(): number {
        return this.values.size;
    }

    clear(): void {
        this.values.clear();
    }

    getItem(key: string): string | null {
        return this.values.get(key) ?? null;
    }

    key(index: number): string | null {
        return Array.from(
            this.values.keys()
        )[index] ?? null;
    }

    removeItem(key: string): void {
        this.values.delete(key);
    }

    setItem(
        key: string,
        value: string
    ): void {
        this.values.set(key, value);
    }
}

describe("Checkout idempotency", () => {
    let storage: MemoryStorage;
    let store: CheckoutAttemptStore;

    let sequence: number;

    const items = [
        {
            productId: "product-a",
            quantity: 2
        }
    ];

    beforeEach(() => {
        storage = new MemoryStorage();

        sequence = 0;

        store = new CheckoutAttemptStore(
            storage,

            () => `test-key-${++sequence}`
        );
    });

    it("creates an idempotency key", () => {
        const attempt =
            store.begin("buyer-a", items);

        expect(attempt.key)
            .toBe("test-key-1");
    });

    it("preserves the same key for retries", () => {
        const first =
            store.begin("buyer-a", items);

        const second =
            store.begin("buyer-a", items);

        expect(second)
            .toEqual(first);
    });

    it("preserves the original cart snapshot", () => {
        store.begin("buyer-a", items);

        const retry = store.begin(
            "buyer-a",
            [{
                productId: "product-b",
                quantity: 10
            }]
        );

        expect(retry.items)
            .toEqual(items);
    });

    it("isolates attempts by user ID", () => {
        const first =
            store.begin("buyer-a", items);

        const second =
            store.begin("buyer-b", items);

        expect(first.key)
            .not.toBe(second.key);
    });

    it("removes a completed attempt", () => {
        const first =
            store.begin("buyer-a", items);

        store.complete(
            "buyer-a",
            first.key
        );

        expect(
            store.get("buyer-a")
        ).toBeNull();

        const second =
            store.begin("buyer-a", items);

        expect(first.key)
            .not.toBe(second.key);
    });

    it("does not remove an unrelated attempt", () => {
        store.begin("buyer-a", items);

        store.complete(
            "buyer-a",
            "unrelated-key"
        );

        expect(
            store.get("buyer-a")
        ).not.toBeNull();
    });

    it("restores an unresolved attempt from storage", () => {
        const first =
            store.begin("buyer-a", items);

        const restored =
            new CheckoutAttemptStore(
                storage,
                () => "unused-key"
            );

        expect(
            restored.get("buyer-a")
        ).toEqual(first);
    });

    it("normalizes duplicate product entries", () => {
        const result = normalizeItems([
            {
                productId: "product-b",
                quantity: 1
            },

            {
                productId: "product-a",
                quantity: 2
            },

            {
                productId: "product-b",
                quantity: 3
            }
        ]);

        expect(result).toEqual([
            {
                productId: "product-a",
                quantity: 2
            },

            {
                productId: "product-b",
                quantity: 4
            }
        ]);
    });

    it("compares equivalent cart contents", () => {
        expect(
            sameItems(
                [
                    {
                        productId: "product-a",
                        quantity: 1
                    },
                    {
                        productId: "product-a",
                        quantity: 1
                    }
                ],

                items
            )
        ).toBe(true);
    });
});
