
import React from "react";

import ReactDOM from "react-dom/client";

import {
    BrowserRouter
} from "react-router-dom";

import {
    QueryClient,
    QueryClientProvider
} from "@tanstack/react-query";

import axios from "axios";

import App from "./App";

import "./index.css";

const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 30000,
            gcTime: 300000,

            refetchOnWindowFocus: true,

            retry: (failureCount, error) => {
                if (
                    axios.isAxiosError(error) &&
                    error.response &&
                    error.response.status >= 400 &&
                    error.response.status < 500
                ) {
                    return false;
                }

                return failureCount < 2;
            }
        },

        mutations: {
            retry: false
        }
    }
});

ReactDOM.createRoot(
    document.getElementById("root")!
).render(
    <React.StrictMode>
        <QueryClientProvider client={queryClient}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </QueryClientProvider>
    </React.StrictMode>
);
