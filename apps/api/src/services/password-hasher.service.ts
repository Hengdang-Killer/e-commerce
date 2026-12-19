
import bcrypt from "bcryptjs";

export class PasswordHasher {
    private readonly saltRounds = 12;

    async hash(password: string): Promise<string> {
        return bcrypt.hash(password, this.saltRounds);
    }

    async compare(
        password: string,
        passwordHash: string,
    ): Promise<boolean> {
        return bcrypt.compare(password, passwordHash);
    }
}

export const passwordHasher = new PasswordHasher();