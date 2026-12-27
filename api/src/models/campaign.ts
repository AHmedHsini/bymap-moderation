import { Schema, model } from 'mongoose';
import { DELAYS } from '../campaigns/schedule.js';

export const Campaign = model(
  'Campaign',
  new Schema({
    title: { type: String, required: true },
    message: { type: String, required: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    // null: the whole city
    zoneId: { type: Schema.Types.ObjectId, ref: 'Zone', default: null },
    requestedAt: { type: Date, required: true },
    // Counted when the plan was made.
    audience: { type: Number, required: true },
    delayed: {
      quietHours: { type: Number, required: true },
      cap: { type: Number, required: true },
    },
    createdBy: {
      staffId: { type: Schema.Types.ObjectId, ref: 'Staff', required: true },
      name: { type: String, required: true },
    },
    createdAt: { type: Date, default: Date.now, index: -1 },
  }),
);

/** One line of a send plan. Nothing is really sent. */
export const Notification = model(
  'Notification',
  new Schema({
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sendAt: { type: Date, required: true },
    delay: { type: String, enum: DELAYS, required: true },
  })
    .index({ campaignId: 1, sendAt: 1 })
    .index({ userId: 1, sendAt: 1 }),
);
