import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config.js';
import { ROLES } from '../models/staff.js';

const claimsSchema = z.object({ sub: z.string(), name: z.string(), role: z.enum(ROLES) });

export interface CurrentStaff {
  id: string;
  name: string;
  role: z.infer<typeof claimsSchema>['role'];
}

export function signToken(staff: CurrentStaff): string {
  return jwt.sign({ name: staff.name, role: staff.role }, config.JWT_SECRET, {
    subject: staff.id,
    algorithm: 'HS256',
    expiresIn: '1h',
  });
}

/** Throws if the token is forged, expired or malformed. */
export function verifyToken(token: string): CurrentStaff {
  const claims = claimsSchema.parse(
    jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] }),
  );
  return { id: claims.sub, name: claims.name, role: claims.role };
}
