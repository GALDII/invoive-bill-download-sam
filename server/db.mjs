import { PrismaPg } from '@prisma/adapter-pg';
import pkg from '@prisma/client';

try {
  process.loadEnvFile();
} catch {
  // No .env file: the host provides the environment variables
}
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');

export const { Prisma } = pkg;
export const prisma = new pkg.PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
