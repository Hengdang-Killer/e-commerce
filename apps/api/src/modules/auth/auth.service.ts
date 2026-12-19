
import { Prisma } from "@prisma/client";
import { userRepository } from "../../repositories/user.repository.js";
import { passwordHasher } from "../../services/password-hasher.service.js";
import { tokenService } from "../../services/token.service.js";
import { AppError } from "../../utils/app-error.js";

export class AuthService {
    async register(email: string, password: string) {
        const normalizedEmail = email.trim().toLowerCase();

        const existingUser =
            await userRepository.findByEmail(normalizedEmail);

        if (existingUser) {
            throw new AppError("Email is already registered", 409);
        }

        const passwordHash = await passwordHasher.hash(password);

        try {
            const user = await userRepository.create({
                email: normalizedEmail,
                passwordHash,
            });

            const accessToken = await tokenService.generateAccessToken({
                id: user.id,
                role: user.role,
            });

            return { user, accessToken };
        } catch (error) {
            // Handles simultaneous registration attempts for the same email.
            if (
                error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === "P2002"
            ) {
                throw new AppError("Email is already registered", 409);
            }

            throw error;
        }
    }

    async login(email: string, password: string) {
        const normalizedEmail = email.trim().toLowerCase();

        const user = await userRepository.findByEmail(normalizedEmail);

        if (!user) {
            throw new AppError("Invalid email or password", 401);
        }

        const passwordMatches = await passwordHasher.compare(
            password,
            user.passwordHash,
        );

        if (!passwordMatches) {
            throw new AppError("Invalid email or password", 401);
        }

        const accessToken = await tokenService.generateAccessToken({
            id: user.id,
            role: user.role,
        });

        return {
            user: {
                id: user.id,
                email: user.email,
                role: user.role,
                createdAt: user.createdAt,
            },
            accessToken,
        };
    }

    async getProfile(userId: string) {
        const user = await userRepository.findById(userId);

        if (!user) {
            throw new AppError("User not found", 404);
        }

        return user;
    }
}

export const authService = new AuthService();
