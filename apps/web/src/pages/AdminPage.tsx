
import {
    useState,
    type FormEvent
} from "react";

import {
    useMutation,
    useQuery,
    useQueryClient
} from "@tanstack/react-query";

import {
    productApi
} from "../api/services";

import {
    useAuthStore
} from "../store/auth.store";

import type {
    Product
} from "../types";

import {
    ErrorMessage,
    Loading,
    Pagination,
    Empty,
    Status
} from "../components/Common";

import {
    money
} from "../utils/format";

interface ProductForm {
    name: string;
    description: string;
    price: string;
    stock: string;
}

const emptyForm: ProductForm = {
    name: "",
    description: "",
    price: "",
    stock: "0"
};

function StockEditor({
    product,
    disabled,
    onSave
}: {
    product: Product;
    disabled: boolean;

    onSave: (
        stock: number,
        expectedStock: number
    ) => void;
}) {
    const [stock, setStock] =
        useState(String(product.stock));

    return (
        <form
            className="stock-editor"

            onSubmit={event => {
                event.preventDefault();

                onSave(
                    Number(stock),
                    product.stock
                );
            }}
        >
            <input
                aria-label={`Stock for ${product.name}`}
                type="number"
                min={0}
                max={1000000}
                step={1}
                required
                value={stock}

                onChange={event =>
                    setStock(event.target.value)
                }
            />

            <button
                className="secondary"
                disabled={
                    disabled ||
                    Number(stock) === product.stock
                }
            >
                Save
            </button>
        </form>
    );
}

export default function AdminPage() {
    const user =
        useAuthStore(state => state.user)!;

    const queryClient = useQueryClient();

    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");

    const [status, setStatus] =
        useState<"all" | "active" | "inactive">(
            "all"
        );

    const [editing, setEditing] =
        useState<Product | null>(null);

    const [form, setForm] =
        useState<ProductForm>(emptyForm);

    const adminKey = [
        "private",
        user.id,
        "admin-products"
    ];

    const query = useQuery({
        queryKey: [
            ...adminKey,
            page,
            search,
            status
        ],

        queryFn: () =>
            productApi.listAdmin({
                page,
                limit: 10,
                search: search || undefined,
                status
            })
    });

    async function refresh() {
        await Promise.all([
            queryClient.invalidateQueries({
                queryKey: adminKey
            }),

            queryClient.invalidateQueries({
                queryKey: ["products"]
            })
        ]);
    }

    function resetForm() {
        setEditing(null);
        setForm(emptyForm);
    }

    const save = useMutation({
        mutationFn: async () => {
            const input = {
                name: form.name.trim(),

                description:
                    form.description.trim(),

                price: Number(form.price)
            };

            if (editing) {
                return productApi.update(
                    editing.id,
                    input
                );
            }

            return productApi.create({
                ...input,
                stock: Number(form.stock)
            });
        },

        onSuccess: async () => {
            resetForm();
            await refresh();
        }
    });

    const stockMutation = useMutation({
        mutationFn: ({
            id,
            stock,
            expectedStock
        }: {
            id: string;
            stock: number;
            expectedStock: number;
        }) => productApi.updateStock(
            id,
            stock,
            expectedStock
        ),

        onSuccess: refresh,
        onError: refresh
    });

    const toggle = useMutation({
        mutationFn: (product: Product) =>
            product.isActive
                ? productApi.deactivate(product.id)
                : productApi.update(
                    product.id,
                    { isActive: true }
                ),

        onSuccess: refresh
    });

    const busy =
        save.isPending ||
        stockMutation.isPending ||
        toggle.isPending;

    function submit(event: FormEvent) {
        event.preventDefault();
        save.mutate();
    }

    return (
        <>
            <div className="section-heading">
                <div>
                    <span className="eyebrow">
                        ADMINISTRATION
                    </span>

                    <h1>Catalog dashboard</h1>
                </div>
            </div>

            <div className="admin-layout">
                <section className="panel">
                    <h2>
                        {editing
                            ? "Edit product"
                            : "Create product"}
                    </h2>

                    <form onSubmit={submit}>
                        <label>
                            Product name

                            <input
                                required
                                minLength={2}
                                maxLength={150}
                                value={form.name}

                                onChange={event =>
                                    setForm({
                                        ...form,
                                        name: event.target.value
                                    })
                                }
                            />
                        </label>

                        <label>
                            Description

                            <textarea
                                rows={4}
                                maxLength={2000}
                                value={form.description}

                                onChange={event =>
                                    setForm({
                                        ...form,

                                        description:
                                            event.target.value
                                    })
                                }
                            />
                        </label>

                        <label>
                            Price (INR)

                            <input
                                type="number"
                                min="0.01"
                                max="9999999999.99"
                                step="0.01"
                                required
                                value={form.price}

                                onChange={event =>
                                    setForm({
                                        ...form,
                                        price: event.target.value
                                    })
                                }
                            />
                        </label>

                        {!editing && (
                            <label>
                                Initial stock

                                <input
                                    type="number"
                                    min={0}
                                    max={1000000}
                                    step={1}
                                    required
                                    value={form.stock}

                                    onChange={event =>
                                        setForm({
                                            ...form,

                                            stock:
                                                event.target.value
                                        })
                                    }
                                />
                            </label>
                        )}

                        <ErrorMessage error={save.error} />

                        <button disabled={busy}>
                            {editing
                                ? "Save product"
                                : "Create product"}
                        </button>

                        {editing && (
                            <button
                                type="button"
                                className="secondary"
                                disabled={busy}
                                onClick={resetForm}
                            >
                                Cancel editing
                            </button>
                        )}
                    </form>
                </section>

                <section className="panel">
                    <div className="section-heading">
                        <h2>Inventory</h2>

                        <span className="muted">
                            {query.data?.pagination.total ?? 0}
                            {" products"}
                        </span>
                    </div>

                    <form
                        className="admin-filters"

                        onSubmit={event => {
                            event.preventDefault();

                            const formData =
                                new FormData(event.currentTarget);

                            setPage(1);

                            setSearch(
                                String(
                                    formData.get("search") ?? ""
                                ).trim()
                            );
                        }}
                    >
                        <input
                            name="search"
                            placeholder="Search inventory"
                        />

                        <select
                            value={status}

                            onChange={event => {
                                setPage(1);

                                setStatus(
                                    event.target.value as
                                        typeof status
                                );
                            }}
                        >
                            <option value="all">
                                All statuses
                            </option>

                            <option value="active">
                                Active
                            </option>

                            <option value="inactive">
                                Inactive
                            </option>
                        </select>

                        <button className="secondary">
                            Search
                        </button>
                    </form>

                    <ErrorMessage
                        error={
                            query.error ||
                            stockMutation.error ||
                            toggle.error
                        }
                    />

                    {query.isPending && <Loading />}

                    {query.data?.products.length === 0 && (
                        <Empty message="No matching products." />
                    )}

                    <div className="table-scroll">
                        <table>
                            <thead>
                                <tr>
                                    <th>Product</th>
                                    <th>Price</th>
                                    <th>Stock</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {query.data?.products.map(product => (
                                    <tr key={product.id}>
                                        <td>
                                            {product.name}
                                        </td>

                                        <td>
                                            {money(product.price)}
                                        </td>

                                        <td>
                                            <StockEditor
                                                key={
                                                    `${product.id}:${product.stock}`
                                                }

                                                product={product}

                                                disabled={
                                                    busy ||
                                                    !product.isActive
                                                }

                                                onSave={(
                                                    stock,
                                                    expectedStock
                                                ) =>
                                                    stockMutation.mutate({
                                                        id: product.id,
                                                        stock,
                                                        expectedStock
                                                    })
                                                }
                                            />
                                        </td>

                                        <td>
                                            <Status
                                                value={
                                                    product.isActive
                                                        ? "ACTIVE"
                                                        : "INACTIVE"
                                                }
                                            />
                                        </td>

                                        <td>
                                            <div className="actions">
                                                <button
                                                    className="secondary"
                                                    disabled={busy}

                                                    onClick={() => {
                                                        setEditing(product);

                                                        setForm({
                                                            name: product.name,

                                                            description:
                                                                product.description ?? "",

                                                            price: product.price,

                                                            stock:
                                                                String(product.stock)
                                                        });
                                                    }}
                                                >
                                                    Edit
                                                </button>

                                                <button
                                                    className={
                                                        product.isActive
                                                            ? "danger-outline"
                                                            : "secondary"
                                                    }

                                                    disabled={busy}

                                                    onClick={() => {
                                                        if (
                                                            !product.isActive ||
                                                            window.confirm(
                                                                `Deactivate ${product.name}?`
                                                            )
                                                        ) {
                                                            toggle.mutate(product);
                                                        }
                                                    }}
                                                >
                                                    {product.isActive
                                                        ? "Deactivate"
                                                        : "Activate"}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {query.data && (
                        <Pagination
                            data={query.data.pagination}
                            onChange={setPage}
                        />
                    )}
                </section>
            </div>
        </>
    );
}
