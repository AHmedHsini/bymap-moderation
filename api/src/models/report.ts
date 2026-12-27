import { Schema, model } from 'mongoose';

export const REPORT_REASONS = ['spam', 'scam', 'hate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = ['open', 'closed'] as const;

export const DECISION_ACTIONS = [
  'dismiss',
  'remove_post',
  'warn_author',
  'suspend_author',
] as const;
export type DecisionAction = (typeof DECISION_ACTIONS)[number];

const decisionSchema = new Schema(
  {
    action: { type: String, enum: DECISION_ACTIONS, required: true },
    reason: { type: String, required: true, trim: true },
    staffId: { type: Schema.Types.ObjectId, ref: 'Staff', required: true },
    decidedAt: { type: Date, required: true },
  },
  { _id: false },
);

const reportSchema = new Schema({
  postId: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
  // Copied from the post, which never changes city: filters and statistics
  // by city then need no join.
  cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
  reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  reason: { type: String, enum: REPORT_REASONS, required: true },
  comment: { type: String, default: '' },
  status: { type: String, enum: REPORT_STATUSES, default: 'open', required: true },
  decision: { type: decisionSchema },
  createdAt: { type: Date, default: Date.now },
});

reportSchema.index({ status: 1, createdAt: 1 }); // the queue, oldest first
reportSchema.index({ postId: 1, status: 1 }); // closing every open report of a post

export const Report = model('Report', reportSchema);
