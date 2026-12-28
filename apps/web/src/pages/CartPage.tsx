
import {
    useState
} from "react";

import {
    Link,
    useNavigate
} from "react-router-dom";

import {
    useMutation,
    useQuery,
    useQueryClient
} from "@tanstack/react-query";

import {
    cartApi,
    orderApi
} from "../api/services";

import {
    useAuthStore
} from "../store/auth.store";

import {
    getCheckoutAttempts
} from "../utils/checkout";

import {
    money
} from "../utils/format";

import {
    ErrorMessage,
    Loading,
    Empty
} from "../components/Common";

import type {
    CheckoutAttempt
} from "../utils/checkout";

export default function CartPage() {
    const user =
        useAuthStore(state => state.user)!;

    const queryClient = useQueryClient();

    const navigate = useNavigate();

    const [pendingAttempt, setPendingAttempt] =
        useState<CheckoutAttempt | null>(
            () => getCheckoutAttempts().get(user.id)
        );

    const key = [
        "private",
        user.id,
        "cart"
    ];

    const query = useQuery({
        queryKey: key,

        queryFn: () => cartApi.get()
    });

    const update = useMutation({
        mutationFn: ({
            productId,
            quantity
        }: {
            productId: string;
            quantity: number;
        }) => cartApi.update(
            productId,
            quantity
        ),

        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: key
            });
        }
    });

    const remove = useMutation({
        mutationFn: (id: string) =>
            cartApi.remove(id),

        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: key
            });
        }
    });

    const clear = useMutation({
        mutationFn: () => cartApi.clear(),

        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: key
            });
        }
    });

    const checkout = useMutation({
        mutationFn: async () => {
            const store =
                getCheckoutAttempts();

            const attempt =
                store.get(user.id) ??
                store.begin(
                    user.id,

                    (query.data?.items ?? [])
                        .map(item => ({
                            productId: item.productId,
                            quantity: item.quantity
                        }))
                );

            setPendingAttempt(attempt);

            return {
                attempt,

                order: await orderApi.create(
                    attempt.items,
                    attempt.key
                )
            };
        },

        onSuccess: async ({
            attempt,
            order
        }) => {
            getCheckoutAttempts().complete(
                user.id,
                attempt.key
            );

            setPendingAttempt(null);

            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: ["private", user.id]
                }),

                queryClient.invalidateQueries({
                    queryKey: ["products"]
                })
            ]);

            navigate(`/orders/${order.id}`);
        }
    });

    const busy =
        update.isPending ||
        remove.isPending ||
        clear.isPending ||
        checkout.isPending;

    if (query.isPending) {
        return <Loading />;
    }

    if (query.isError) {
        return <ErrorMessage error={query.error} />;
    }

    const cart = query.data;

    return (
        <>
            <div className="section-heading">
                <h1>Shopping cart</h1>

                <button
                    className="secondary"
                    disabled={busy || !cart.items.length}
                    onClick={() => clear.mutate()}
                >
                    Clear cart
                </button>
            </div>

            <ErrorMessage
                error={
                    update.error ||
                    remove.error ||
                    clear.error ||
                    checkout.error
                }
            />

            {pendingAttempt && (
                <div className="notice">
                    <strong>
                        An unresolved checkout exists.
                    </strong>

                    <p>
                        Retry the original request to avoid
                        creating a duplicate order. Changes
                        to your cart will not affect this retry.
                    </p>

                    <p>
                        {pendingAttempt.items.reduce(
                            (sum, item) =>
                                sum + item.quantity,
                            0
                        )} units in the original request.
                    </p>
                </div>
            )}

            <div className="checkout-layout">
                <section className="stack">
                    {cart.items.length === 0 && (
                        <Empty message="Your cart is empty." />
                    )}

                    {cart.items.map(item => (
                        <article
                            className="cart-item panel"
                            key={item.productId}
                        >
                            <div>
                                <Link
                                    to={`/products/${item.productId}`}
                                >
                                    {item.name || "Unavailable product"}
                                </Link>

                                <p className="muted">
                                    {item.unitPrice
                                        ? money(item.unitPrice)
                                        : "Price unavailable"}
                                </p>

                                {!item.available && (
                                    <p className="error-text">
                                        Available stock: {item.availableStock}
                                    </p>
                                )}
                            </div>

                            <div className="quantity-control">
                                <button
                                    className="secondary"
                                    disabled={
                                        busy ||
                                        item.quantity <= 1
                                    }

                                    onClick={() =>
                                        update.mutate({
                                            productId: item.productId,
                                            quantity: item.quantity - 1
                                        })
                                    }
                                >
                                    −
                                </button>

                                <span>{item.quantity}</span>

                                <button
                                    className="secondary"
                                    disabled={
                                        busy ||
                                        item.quantity >= Math.min(
                                            100,
                                            item.availableStock
                                        )
                                    }

                                    onClick={() =>
                                        update.mutate({
                                            productId: item.productId,
                                            quantity: item.quantity + 1
                                        })
                                    }
                                >
                                    +
                                </button>
                            </div>

                            <strong>
                                {item.subtotal
                                    ? money(item.subtotal)
                                    : "—"}
                            </strong>

                            <button
                                className="danger-outline"
                                disabled={busy}

                                onClick={() =>
                                    remove.mutate(item.productId)
                                }
                            >
                                Remove
                            </button>
                        </article>
                    ))}

                    <Link to="/">
                        ← Continue shopping
                    </Link>
                </section>

                <aside className="panel summary">
                    <h2>Order summary</h2>

                    <p>
                        Items: {cart.totalQuantity}
                    </p>

                    <div className="summary-total">
                        <span>Available items total</span>
                        <strong>
                            {money(cart.totalAmount)}
                        </strong>
                    </div>

                    {!cart.canCheckout &&
                        cart.items.length > 0 && (
                            <p className="error-text">
                                Resolve unavailable items
                                before checkout.
                            </p>
                        )}

                    <p className="muted">
                        Stock and prices are validated
                        by the server when placing the order.
                    </p>

                    <button
                        disabled={
                            busy ||
                            (!cart.canCheckout &&
                                !pendingAttempt)
                        }

                        onClick={() =>
                            checkout.mutate()
                        }
                    >
                        {checkout.isPending
                            ? "Placing order..."
                            : pendingAttempt
                                ? "Retry original checkout"
                                : "Proceed to checkout"}
                    </button>

                    <small className="muted">
                        Demo checkout. No real payment
                        will be collected.
                    </small>
                </aside>
            </div>
        </>
    );
}
