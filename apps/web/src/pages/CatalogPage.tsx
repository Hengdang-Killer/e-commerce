
import {
    useState,
    type FormEvent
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
    Package,
    Search,
    ShoppingCart
} from "lucide-react";

import {
    productApi,
    cartApi
} from "../api/services";

import {
    useAuthStore
} from "../store/auth.store";

import {
    money
} from "../utils/format";

import {
    Loading,
    ErrorMessage,
    Empty,
    Pagination
} from "../components/Common";

import type {
    ProductFilters
} from "../types";

export default function CatalogPage() {
    const user =
        useAuthStore(state => state.user);

    const navigate = useNavigate();

    const queryClient = useQueryClient();

    const [search, setSearch] = useState("");
    const [minPrice, setMinPrice] = useState("");
    const [maxPrice, setMaxPrice] = useState("");

    const [filters, setFilters] =
        useState<ProductFilters>({
            page: 1,
            limit: 12,
            sortBy: "createdAt",
            sortOrder: "desc"
        });

    const query = useQuery({
        queryKey: ["products", "list", filters],

        queryFn: () =>
            productApi.list(filters)
    });

    const add = useMutation({
        mutationFn: (id: string) =>
            cartApi.add(id, 1),

        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: [
                    "private",
                    user?.id,
                    "cart"
                ]
            });
        }
    });

    function applyFilters(event: FormEvent) {
        event.preventDefault();

        setFilters(current => ({
            ...current,

            page: 1,
            search: search.trim() || undefined,

            minPrice: minPrice
                ? Number(minPrice)
                : undefined,

            maxPrice: maxPrice
                ? Number(maxPrice)
                : undefined
        }));
    }

    function addProduct(id: string) {
        if (!user) {
            navigate("/login", {
                state: { from: "/" }
            });

            return;
        }

        add.mutate(id);
    }

    return (
        <>
            <section className="hero">
                <span className="eyebrow">
                    YOUR EVERYDAY MARKETPLACE
                </span>

                <h1>Discover something useful.</h1>

                <p>
                    Find your next purchase,
                    shop securely and track
                    every order in one place.
                </p>
            </section>

            <form
                className="filters panel"
                onSubmit={applyFilters}
            >
                <label className="search-field">
                    Search
                    <input
                        value={search}
                        onChange={event =>
                            setSearch(event.target.value)
                        }
                        placeholder="Search products..."
                    />
                </label>

                <label>
                    Min price
                    <input
                        type="number"
                        min="0"
                        value={minPrice}
                        onChange={event =>
                            setMinPrice(event.target.value)
                        }
                    />
                </label>

                <label>
                    Max price
                    <input
                        type="number"
                        min={minPrice || "0"}
                        value={maxPrice}
                        onChange={event =>
                            setMaxPrice(event.target.value)
                        }
                    />
                </label>

                <label>
                    Sort
                    <select
                        value={
                            `${filters.sortBy}:${filters.sortOrder}`
                        }
                        onChange={event => {
                            const [sortBy, sortOrder] =
                                event.target.value.split(":");

                            setFilters(current => ({
                                ...current,
                                page: 1,

                                sortBy:
                                    sortBy as ProductFilters["sortBy"],

                                sortOrder:
                                    sortOrder as ProductFilters["sortOrder"]
                            }));
                        }}
                    >
                        <option value="createdAt:desc">
                            Newest
                        </option>

                        <option value="price:asc">
                            Price: low to high
                        </option>

                        <option value="price:desc">
                            Price: high to low
                        </option>

                        <option value="name:asc">
                            Name A–Z
                        </option>
                    </select>
                </label>

                <label className="inline-label">
                    <input
                        type="checkbox"
                        checked={filters.inStock === "true"}
                        onChange={event =>
                            setFilters(current => ({
                                ...current,
                                page: 1,

                                inStock:
                                    event.target.checked
                                        ? "true"
                                        : undefined
                            }))
                        }
                    />
                    In stock
                </label>

                <button type="submit">
                    <Search size={17} />
                    Search
                </button>
            </form>

            <div className="section-heading">
                <h2>Products</h2>

                <span className="muted">
                    {query.data?.pagination.total ?? 0} results
                </span>
            </div>

            <ErrorMessage error={query.error} />
            <ErrorMessage error={add.error} />

            {add.isSuccess && (
                <p className="success-message" role="status">
                    Product added to cart.
                </p>
            )}

            {query.isPending && <Loading />}

            {query.data?.products.length === 0 && (
                <Empty message="No products found." />
            )}

            <div className="product-grid">
                {query.data?.products.map(product => (
                    <article
                        className="product-card"
                        key={product.id}
                    >
                        <Link
                            to={`/products/${product.id}`}
                            className="product-image"
                        >
                            <Package size={56} />
                        </Link>

                        <div className="product-body">
                            <Link
                                className="product-title"
                                to={`/products/${product.id}`}
                            >
                                {product.name}
                            </Link>

                            <p className="muted product-description">
                                {product.description ||
                                    "View product details"}
                            </p>

                            <strong className="price">
                                {money(product.price)}
                            </strong>

                            <span className="muted">
                                {product.stock > 0
                                    ? `${product.stock} available`
                                    : "Out of stock"}
                            </span>

                            {user?.role !== "ADMIN" && (
                                <button
                                    disabled={
                                        product.stock === 0 ||
                                        add.isPending
                                    }
                                    onClick={() =>
                                        addProduct(product.id)
                                    }
                                >
                                    <ShoppingCart size={17} />
                                    Add to cart
                                </button>
                            )}
                        </div>
                    </article>
                ))}
            </div>

            {query.data && (
                <Pagination
                    data={query.data.pagination}

                    onChange={page =>
                        setFilters(current => ({
                            ...current,
                            page
                        }))
                    }
                />
            )}
        </>
    );
}
