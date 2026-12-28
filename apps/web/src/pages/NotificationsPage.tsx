
import { useState } from "react";

import { Link } from "react-router-dom";

import {
    useQuery,
    useMutation,
    useQueryClient
} from "@tanstack/react-query";

import {
    Bell
} from "lucide-react";

import {
    notificationApi
} from "../api/services";

import {
    useAuthStore
} from "../store/auth.store";

import {
    formatDate
} from "../utils/format";

import {
    Loading,
    ErrorMessage,
    Empty,
    Pagination
} from "../components/Common";

export default function NotificationsPage() {
    const user =
        useAuthStore(state => state.user)!;

    const queryClient = useQueryClient();

    const [page, setPage] = useState(1);

    const key = [
        "private",
        user.id,
        "notifications"
    ];

    const query = useQuery({
        queryKey: [...key, page],

        queryFn: () =>
            notificationApi.list(page),

        refetchInterval: 30000
    });

    function refresh() {
        return queryClient.invalidateQueries({
            queryKey: key
        });
    }

    const markRead = useMutation({
        mutationFn: (id: string) =>
            notificationApi.markRead(id),

        onSuccess: refresh
    });

    const markAll = useMutation({
        mutationFn: () =>
            notificationApi.markAllRead(),

        onSuccess: refresh
    });

    if (query.isPending) {
        return <Loading />;
    }

    if (query.isError) {
        return <ErrorMessage error={query.error} />;
    }

    return (
        <>
            <div className="section-heading">
                <div>
                    <h1>Notifications</h1>

                    <p className="muted">
                        {query.data.unreadCount} unread
                    </p>
                </div>

                <button
                    className="secondary"

                    disabled={
                        markAll.isPending ||
                        query.data.unreadCount === 0
                    }

                    onClick={() =>
                        markAll.mutate()
                    }
                >
                    Mark all as read
                </button>
            </div>

            <ErrorMessage
                error={markAll.error || markRead.error}
            />

            {!query.data.notifications.length && (
                <Empty message="No notifications yet." />
            )}

            <div className="stack">
                {query.data.notifications.map(item => (
                    <article
                        key={item.id}

                        className={
                            `panel notification ${
                                item.readAt ? "" : "unread"
                            }`
                        }
                    >
                        <Bell size={22} />

                        <div className="grow">
                            <h3>{item.title}</h3>
                            <p>{item.message}</p>

                            <p className="muted">
                                {formatDate(item.createdAt)}
                            </p>

                            {user.role === "BUYER" && (
                                <Link
                                    to={`/orders/${item.orderId}`}
                                >
                                    View order
                                </Link>
                            )}
                        </div>

                        {!item.readAt && (
                            <button
                                className="secondary"
                                disabled={markRead.isPending}

                                onClick={() =>
                                    markRead.mutate(item.id)
                                }
                            >
                                Mark read
                            </button>
                        )}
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
