
import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../src/app.js";

describe("Product API", () => {
    it("should return a paginated product list", async () => {
        const response = await request(app)
            .get("/api/products?page=1&limit=10");

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.products).toBeInstanceOf(Array);
        expect(response.body.data.pagination).toBeDefined();
    });

    it("should reject invalid pagination", async () => {
        const response = await request(app)
            .get("/api/products?page=-1&limit=1000");

        expect(response.status).toBe(400);
    });

    it("should reject unauthenticated product creation", async () => {
        const response = await request(app)
            .post("/api/products")
            .send({
                name: "Test Product",
                price: 100,
                stock: 10,
            });

        expect(response.status).toBe(401);
    });

    it("should reject invalid product IDs", async () => {
        const response = await request(app)
            .get("/api/products/not-a-uuid");

        expect(response.status).toBe(400);
    });
});