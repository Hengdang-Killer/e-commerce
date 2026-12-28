
import {
    ChevronLeft,
    ChevronRight,
    Package
} from "lucide-react";

import type {
    Pagination as PaginationData
} from "../types";

import {
    getErrorMessage
} from "../api/client";

export function Loading() {
    return (
        <div className="empty-state" role="status">
            <div className="spinner" />
            Loading...
        </div>
    );
}

export function ErrorMessage({
    error
}: {
    error: unknown;
}) {
    if (!error) return null;

    return (
        <div className="error-message" role="alert">
            {getErrorMessage(error)}
        </div>
    );
}

export function Empty({
    message
}: {
    message: string;
}) {
    return (
        <div className="empty-state">
            <Package size={36} />
            <p>{message}</p>
        </div>
    );
}

export function Status({
    value
}: {
    value: string;
}) {
    return (
        <span
            className={
                `status status-${value.toLowerCase()}`
            }
        >
            {value.replaceAll("_", " ")}
        </span>
    );
}

export function Pagination({
    data,
    onChange
}: {
    data: PaginationData;
    onChange: (page: number) => void;
}) {
    return (
        <div className="pagination">
            <button
                className="secondary"
                disabled={data.page <= 1}
                onClick={() =>
                    onChange(data.page - 1)
                }
            >
                <ChevronLeft size={16} />
                Previous
            </button>

            <span>
                Page {data.page} of{" "}
                {Math.max(1, data.totalPages)}
            </span>

            <button
                className="secondary"
                disabled={!data.hasNextPage}
                onClick={() =>
                    onChange(data.page + 1)
                }
            >
                Next
                <ChevronRight size={16} />
            </button>
        </div>
    );
}
