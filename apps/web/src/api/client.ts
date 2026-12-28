
import axios, {
    type AxiosInstance,
    type AxiosRequestConfig
} from "axios";

import {
    useAuthStore
} from "../store/auth.store";

import type {
    ApiResponse
} from "../types";

export class ApiClient {
    private readonly http: AxiosInstance;

    constructor(baseURL: string) {
        this.http = axios.create({
            baseURL,
            timeout: 15000,

            headers: {
                "Content-Type": "application/json"
            },

            withCredentials: true
        });

        this.http.interceptors.request.use(
            config => {
                const token =
                    useAuthStore.getState()
                        .accessToken;

                if (token) {
                    config.headers.set(
                        "Authorization",
                        `Bearer ${token}`
                    );
                }

                return config;
            }
        );

        this.http.interceptors.response.use(
            response => response,

            error => {
                if (
                    axios.isAxiosError(error) &&
                    error.response?.status === 401
                ) {
                    const sentToken =
                        error.config?.headers
                            ?.get?.("Authorization");

                    const currentToken =
                        useAuthStore.getState()
                            .accessToken;

                    if (
                        currentToken &&
                        sentToken ===
                        `Bearer ${currentToken}`
                    ) {
                        useAuthStore.getState()
                            .clearSession();
                    }
                }

                return Promise.reject(error);
            }
        );
    }

    async get<T>(
        path: string,
        config?: AxiosRequestConfig
    ): Promise<T> {
        const response =
            await this.http.get<ApiResponse<T>>(
                path,
                config
            );

        return response.data.data;
    }

    async post<T>(
        path: string,
        body?: unknown,
        config?: AxiosRequestConfig
    ): Promise<T> {
        const response =
            await this.http.post<ApiResponse<T>>(
                path,
                body,
                config
            );

        return response.data.data;
    }

    async patch<T>(
        path: string,
        body?: unknown
    ): Promise<T> {
        const response =
            await this.http.patch<ApiResponse<T>>(
                path,
                body
            );

        return response.data.data;
    }

    async delete<T>(
        path: string
    ): Promise<T> {
        const response =
            await this.http.delete<ApiResponse<T>>(
                path
            );

        return response.data.data;
    }
}

export const apiClient = new ApiClient(
    import.meta.env.VITE_API_BASE_URL || "/api"
);

export function getErrorMessage(
    error: unknown
): string {
    if (axios.isAxiosError(error)) {
        if (error.response?.status === 429) {
            return "Too many requests. Please retry shortly.";
        }

        if (error.response?.status === 503) {
            return "Service temporarily unavailable. Please retry.";
        }

        const message =
            error.response?.data?.message;

        if (typeof message === "string") {
            return message;
        }

        if (!error.response) {
            return "Unable to reach the server. Check your connection.";
        }
    }

    return error instanceof Error
        ? error.message
        : "Something went wrong";
}
