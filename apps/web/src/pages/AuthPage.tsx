
import {
    useState,
    type FormEvent
} from "react";

import {
    Link,
    Navigate,
    useNavigate,
    useLocation
} from "react-router-dom";

import {
    useMutation,
    useQueryClient
} from "@tanstack/react-query";

import {
    authApi
} from "../api/services";

import {
    useAuthStore
} from "../store/auth.store";

import {
    ErrorMessage
} from "../components/Common";

export default function AuthPage({
    register = false
}: {
    register?: boolean;
}) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const navigate = useNavigate();
    const location = useLocation();
    const queryClient = useQueryClient();

    const user =
        useAuthStore(state => state.user);

    const setSession =
        useAuthStore(state => state.setSession);

    const mutation = useMutation({
        mutationFn: () =>
            register
                ? authApi.register(email, password)
                : authApi.login(email, password),

        onSuccess: async session => {
            await queryClient.cancelQueries({
                queryKey: ["private"]
            });

            queryClient.removeQueries({
                queryKey: ["private"]
            });

            setSession(session);

            const from =
                location.state?.from;

            const destination =
                session.user.role === "ADMIN"
                    ? "/admin"
                    : typeof from === "string" &&
                      from.startsWith("/") &&
                      !from.startsWith("//")
                        ? from
                        : "/";

            navigate(destination, {
                replace: true
            });
        }
    });

    function submit(event: FormEvent) {
        event.preventDefault();

        mutation.mutate();
    }

    if (user) {
        return (
            <Navigate
                to={
                    user.role === "ADMIN"
                        ? "/admin"
                        : "/"
                }
                replace
            />
        );
    }

    return (
        <section className="auth-card panel">
            <h1>
                {register
                    ? "Create account"
                    : "Welcome back"}
            </h1>

            <p className="muted">
                {register
                    ? "Start shopping with Commerce."
                    : "Sign in to your account."}
            </p>

            <form onSubmit={submit}>
                <label>
                    Email
                    <input
                        type="email"
                        value={email}
                        onChange={event =>
                            setEmail(event.target.value)
                        }
                        autoComplete="email"
                        required
                    />
                </label>

                <label>
                    Password
                    <input
                        type="password"
                        value={password}
                        onChange={event =>
                            setPassword(event.target.value)
                        }
                        autoComplete={
                            register
                                ? "new-password"
                                : "current-password"
                        }
                        minLength={register ? 8 : 1}
                        maxLength={72}
                        required
                    />
                </label>

                <ErrorMessage error={mutation.error} />

                <button disabled={mutation.isPending}>
                    {mutation.isPending
                        ? "Please wait..."
                        : register
                            ? "Create account"
                            : "Sign in"}
                </button>
            </form>

            <p>
                {register
                    ? "Already registered? "
                    : "New to Commerce? "}

                <Link
                    to={register ? "/login" : "/register"}
                    state={location.state}
                >
                    {register
                        ? "Sign in"
                        : "Create an account"}
                </Link>
            </p>
        </section>
    );
}
