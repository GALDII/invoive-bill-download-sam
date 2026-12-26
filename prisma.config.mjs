import { defineConfig } from 'prisma/config';

try {
  process.loadEnvFile();
} catch {
  // No .env file: the host provides the environment variables
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Empty is fine for "prisma generate", which never connects
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
