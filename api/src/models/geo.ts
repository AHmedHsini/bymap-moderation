import { Schema, model } from 'mongoose';

export const City = model(
  'City',
  new Schema({
    name: { type: String, required: true, unique: true },
    // Also what makes two simultaneous campaigns on one city conflict.
    campaignCount: { type: Number, default: 0 },
  }),
);

export const Zone = model(
  'Zone',
  new Schema({
    name: { type: String, required: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
  }),
);
