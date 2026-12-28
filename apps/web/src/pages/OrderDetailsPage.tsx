
import {
    useState,
    useEffect
} from "react";

import {
    Link,
    useParams
} from "react-router-dom";

import {
    useMutation,
    useQuery,
    useQueryClient
} from "@tanstack/react-query";

import {
    orderApi
} from "../api/services";

import {
    useAuthStore
} from "../store/auth.store";

import {
    money,
    formatDate,
    shortId
} from "../utils/format";

import {
    ErrorMessage,
    Loading,
    Status
} from "../components/Common";

export default function OrderDetailsPage() {
    const { id = "" } = useParams();

    const user =
        useAuthStore(state => state.user)!;

    const queryClient = useQueryClient();

    const [now, setNow] =
        useState(Date.now());

    const query = useQuery({
        queryKey: [
            "private",
            user.id,
            "order",
            id
        ],

        queryFn: () => orderApi.get(id),

        refetchInterval: query =>
            query.state.data?.status === "PENDING"
                ? 10000
                : 30000
    });

    useEffect(() => {
        const timer = window.setInterval(
            () => setNow(Date.now()),
            1000
        );

        return () => window.clearInterval(timer);
    }, []);

    const mutation = useMutation({
        mutationFn: (
            action: "confirm" | "cancel"
        ) => action === "confirm"
            ? orderApi.confirm(id)
            : orderApi.cancel(id),

        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: [
                        "private",
                        user.id
                    ]
                }),

                queryClient.invalidateQueries({
                    queryKey: ["products"]
                })
            ]);
        }
    });

    if (query.isPending) {
        return <Loading />;
    }

    if (query.isError) {
        return <ErrorMessage error={query.error} />;
    }

    const order = query.data;

    const expiryTimes =
        order.reservations
            .filter(reservation =>
                reservation.status === "ACTIVE" &&
                reservation.expiresAt
            )
            .map(reservation =>
                new Date(
                    reservation.expiresAt!
                ).getTime()
            );

    const expiresAt = expiryTimes.length
        ? Math.min(...expiryTimes)
        : null;

    const secondsRemaining = expiresAt === null
        ? 0
        : Math.max(
            0,
            Math.ceil((expiresAt - now) / 1000)
        );

    const countdown =
        `${Math.floor(secondsRemaining / 60)}:` +
        `${secondsRemaining % 60}`.padStart(2, "0");

    return (
        <>
            <Link to="/orders">
                ← All orders
            </Link>

            <div className="section-heading">
                <h1>Order #{shortId(order.id)}</h1>
                <Status value={order.status} />
            </div>

            <p className="muted">
                Placed {formatDate(order.createdAt)}
            </p>

            <ErrorMessage error={mutation.error} />

            <div className="checkout-layout">
                <section className="stack">
                    {order.items.map(item => (
                        <article
                            className="panel order-row"
                            key={item.id}
                        >
                            <div>
                                <Link
                                    to={`/products/${item.productId}`}
                                >
                                    Product #{shortId(item.productId)}
                                </Link>

                                <p className="muted">
                                    {item.quantity} ×{" "}
                                    {money(item.unitPrice)}
                                </p>
                            </div>

                            <strong>
                                {money(item.subtotal)}
                            </strong>
                        </article>
                    ))}

                    <section className="panel">
                        <h2>Inventory reservations</h2>

                        {order.reservations.map(item => (
                            <div
                                className="order-row"
                                key={item.productId}
                            >
                                <span>
                                    {shortId(item.productId)}
                                    {" · "}
                                    {item.quantity} units
                                </span>

                                <Status value={item.status} />
                            </div>
                        ))}
                    </section>
                </section>

                <aside className="panel summary">
                    <h2>Order total</h2>

                    <strong className="large-price">
                        {money(order.totalAmount)}
                    </strong>

                    {order.status === "PENDING" && (
                        <>
                            <div className="notice">
                                <span>Reservation expires in</span>

                                <strong className="countdown">
                                    {countdown}
                                </strong>
                            </div>

                            {secondsRemaining === 0 && (
                                <p className="muted">
                                    Reservation deadline reached.
                                    Waiting for server status update.
                                </p>
                            )}

                            <button
                                disabled={
                                    mutation.isPending ||
                                    secondsRemaining === 0
                                }

                                onClick={() =>
                                    mutation.mutate("confirm")
                                }
                            >
                                Confirm demo checkout
                            </button>

                            <button
                                className="danger-outline"
                                disabled={mutation.isPending}

                                onClick={() => {
                                    if (
                                        window.confirm(
                                            "Cancel this order?"
                                        )
                                    ) {
                                        mutation.mutate("cancel");
                                    }
                                }}
                            >
                                Cancel order
                            </button>

                            <small className="muted">
                                Confirmation does not
                                collect any payment.
                            </small>
                        </>
                    )}

                    {order.status === "CONFIRMED" && (
                        <div className="success-message">
                            Your order is confirmed.
                        </div>
                    )}

                    {order.status === "FAILED" && (
                        <p className="muted">
                            Your reservation expired.
                            Please place another order.
                        </p>
                    )}
                </aside>
            </div>
        </>
    );
}
