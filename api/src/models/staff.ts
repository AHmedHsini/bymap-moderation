import { Schema, model } from 'mongoose';

export const ROLES = ['admin', 'moderator'] as const;
export type Role = (typeof ROLES)[number];

/** A person who signs in to the console. */
export const Staff = model(
  'Staff',
  new Schema({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    // Never returned unless a query asks for it explicitly.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true },
  }),
  'staff',
);
