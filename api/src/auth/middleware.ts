import type { RequestHandler } from 'express';
import { HttpError } from '../errors.js';
import type { Role } from '../models/staff.js';
import { verifyToken, type CurrentStaff } from './token.js';

declare global {
  // The documented way to add a field to Express's Request.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      staff?: CurrentStaff;
    }
  }
}

/** 401 when nobody is signed in. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'Authentication required');
  try {
    req.staff = verifyToken(token);
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }
  next();
};

/** 403 when signed in with the wrong role. Use after requireAuth. */
export const requireRole =
  (role: Role): RequestHandler =>
  (req, _res, next) => {
    if (req.staff?.role !== role) throw new HttpError(403, `Requires the ${role} role`);
    next();
  };
