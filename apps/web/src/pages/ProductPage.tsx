
import {
    useState
} from "react";

import {
    Link,
    useParams,
    useNavigate
} from "react-router-dom";

import {
    useMutation,
    useQuery,
    useQueryClient
} from "@tanstack/react-query";

import { Package } from "lucide-react";

import {
    productApi,
    cartApi
} from "../api/services";

import {
    useAuthStore
} from "../store/auth.store";

import {
    ErrorMessage,
    Loading
} from "../components/Common";

import {
    money
} from "../utils/format";

export default function ProductPage() {
    const { id = "" } = useParams();

    const user =
        useAuthStore(state => state.user);

    const navigate = useNavigate();

    const queryClient = useQueryClient();

    const [quantity, setQuantity] =
        useState(1);

    const query = useQuery({
        queryKey: ["products", id],

        queryFn: () =>
            productApi.get(id)
    });

    const mutation = useMutation({
        mutationFn: () =>
            cartApi.add(id, quantity),

        onSuccess: async () => {
            await queryClient.invalidateQueries({
                queryKey: [
                    "private",
                    user?.id,
                    "cart"
                ]
            });

            navigate("/cart");
        }
    });

    if (query.isPending) {
        return <Loading />;
    }

    if (query.isError) {
        return <ErrorMessage error={query.error} />;
    }

    const product = query.data;

    return (
        <>
            <Link to="/">← Back to products</Link>

            <section className="product-detail panel">
                <div className="product-image large">
                    <Package size={100} />
                </div>

                <div className="stack">
                    <h1>{product.name}</h1>

                    <strong className="price large-price">
                        {money(product.price)}
                    </strong>

                    <p>
                        {product.description ||
                            "No description available."}
                    </p>

                    <p className="muted">
                        {product.stock} units available
                    </p>

                    {user?.role !== "ADMIN" && (
                        <>
                            <label>
                                Quantity

                                <input
                                    type="number"
                                    min={1}
                                    max={Math.max(
                                        1,
                                        Math.min(100, product.stock)
                                    )}
                                    value={quantity}
                                    onChange={event =>
                                        setQuantity(
                                            Number(event.target.value)
                                        )
                                    }
                                />
                            </label>

                            <button
                                disabled={
                                    mutation.isPending ||
                                    quantity < 1 ||
                                    quantity > Math.min(
                                        100,
                                        product.stock
                                    ) ||
                                    !Number.isInteger(quantity)
                                }

                                onClick={() => {
                                    if (!user) {
                                        navigate("/login", {
                                            state: {
                                                from: `/products/${id}`
                                            }
                                        });

                                        return;
                                    }

                                    mutation.mutate();
                                }}
                            >
                                Add to cart
                            </button>
                        </>
                    )}

                    <ErrorMessage error={mutation.error} />
                </div>
            </section>
        </>
    );
}
