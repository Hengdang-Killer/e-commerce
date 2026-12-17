import { describe, expect, it } from "vitest";
import request from "supertest";

import app from "../src/app.js";

describe("Health API", () => {
    it("should return 200 when the application is running", async () => {
        const response = await request(app).get("/health");

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            success: true,
            message: "E-commerce API is running"
        });

        expect(response.body.timestamp).toBeDefined();
    });

    it("should return 404 for unknown routes", async () => {
        const response = await request(app).get("/unknown-route");

        expect(response.status).toBe(404);

        expect(response.body).toMatchObject({
            success: false,
            message: "Route not found"
        });
    });
});