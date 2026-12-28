
import { useState } from "react";

import {
    Link
} from "react-router-dom";

import {
    useQuery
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
    Empty,
    Status,
    Pagination
} from "../components/Common";

export default function OrdersPage() {
    const user =
        useAuthStore(state => state.user)!;

    const [page, setPage] = useState(1);

    const query = useQuery({
        queryKey: [
            "private",
            user.id,
            "orders",
            page
        ],

        queryFn: () => orderApi.list(page),

        refetchInterval: 30000
    });

    if (query.isPending) {
        return <Loading />;
    }

    if (query.isError) {
        return <ErrorMessage error={query.error} />;
    }

    return (
        <>
            <h1>Your orders</h1>

            {query.data.orders.length === 0 && (
                <Empty message="You have no orders yet." />
            )}

            <div className="stack">
                {query.data.orders.map(order => (
                    <article
                        className="panel order-row"
                        key={order.id}
                    >
                        <div>
                            <h3>
                                Order #{shortId(order.id)}
                            </h3>

                            <p className="muted">
                                {formatDate(order.createdAt)}
                            </p>

                            <span>
                                {order.items.length} products
                            </span>
                        </div>

                        <Status value={order.status} />

                        <strong>
                            {money(order.totalAmount)}
                        </strong>

                        <Link
                            className="button secondary"
                            to={`/orders/${order.id}`}
                        >
                            View details
                        </Link>
                    </article>
                ))}
            </div>

            <Pagination
                data={query.data.pagination}
                onChange={setPage}
            />
        </>
    );
}
