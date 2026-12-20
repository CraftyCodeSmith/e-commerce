import { defineConfig } from 'drizzle-kit';
export default defineConfig({
  dialect: 'postgresql',
  schema: ['./src/db/schema.ts', './src/db/auth-schema.ts', './src/db/email-queue-schema.ts'],
  out: './drizzle',
  dbCredentials: {
    database: 'postgres',
    host: process.env.DATABASE_HOST!,
    password: process.env.DATABASE_PASSWORD!,
    user: process.env.DATABASE_USER!,
    port: process.env.DATABASE_PORT! ? parseInt(process.env.DATABASE_PORT!) : 5432,
  },
});
