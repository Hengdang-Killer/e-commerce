
import { prisma } from "../config/prisma.js";

export class UserRepository {
    async findByEmail(email: string) {
        return prisma.user.findUnique({
            where: { email },
        });
    }

    async findById(id: string) {
        return prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                email: true,
                role: true,
                createdAt: true,
            },
        });
    }

    async create(data: {
        email: string;
        passwordHash: string;
    }) {
        return prisma.user.create({
            data: {
                email: data.email,
                passwordHash: data.passwordHash,
                role: "BUYER",
            },
            select: {
                id: true,
                email: true,
                role: true,
                createdAt: true,
            },
        });
    }
}

export const userRepository = new UserRepository();