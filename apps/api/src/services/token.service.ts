
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { env } from "../config/env.js";

const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

const tokenPayloadSchema = z.object({
    sub: z.string().uuid(),
    role: z.enum(["BUYER", "ADMIN"]),
});

export type AuthenticatedUser = {
    id: string;
    role: "BUYER" | "ADMIN";
    expiresAt: number;
};

export class TokenService {
    async generateAccessToken(
        user: Pick<AuthenticatedUser, "id" | "role">
    ): Promise<string> {
        return new SignJWT({ role: user.role })
            .setProtectedHeader({ alg: "HS256" })
            .setSubject(user.id)
            .setIssuer("ecommerce-api")
            .setAudience("ecommerce-client")
            .setIssuedAt()
            .setExpirationTime(env.JWT_ACCESS_EXPIRES_IN)
            .sign(secret);
    }

    async verifyAccessToken(token: string): Promise<AuthenticatedUser> {
        const { payload } = await jwtVerify(token, secret, {
            issuer: "ecommerce-api",
            audience: "ecommerce-client",
            algorithms: ["HS256"],
        });

        const parsed = tokenPayloadSchema.safeParse(payload);

        if (!parsed.success) {
            throw new Error("Invalid token payload");
        }

        if(typeof payload.exp !== "number") {
            throw new Error("Access token expiration is missing");
        }

        return {
            id: parsed.data.sub,
            role: parsed.data.role,
            expiresAt: payload.exp*1000
        };
    }
}

export const tokenService = new TokenService();
