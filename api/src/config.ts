import { z } from 'zod';

try {
  process.loadEnvFile(); // existing environment variables take priority
} catch {
  // No .env file: rely on the environment (CI, containers).
}

const schema = z.object({
  PORT: z.coerce.number().int().default(3000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must have at least 32 characters'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
}

export const config = parsed.data;
