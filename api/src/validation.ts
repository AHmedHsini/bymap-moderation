import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid id');

export const pagination = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
