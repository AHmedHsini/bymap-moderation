import { Schema, model } from 'mongoose';

export const USER_STATUSES = ['active', 'warned', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** A resident or shop using the ByMap app. Console accounts live in Staff. */
export const User = model(
  'User',
  new Schema({
    name: { type: String, required: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'Zone', required: true, index: true },
    status: { type: String, enum: USER_STATUSES, default: 'active', required: true },
    createdAt: { type: Date, default: Date.now },
  }),
);
