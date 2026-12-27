import { Schema, model } from 'mongoose';

export const POST_STATUSES = ['published', 'removed'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const Post = model(
  'Post',
  new Schema({
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'Zone', required: true },
    placeName: { type: String, required: true },
    content: { type: String, required: true },
    status: { type: String, enum: POST_STATUSES, default: 'published', required: true },
    createdAt: { type: Date, default: Date.now },
  }),
);
