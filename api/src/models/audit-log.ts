import { Schema, model } from 'mongoose';
import { DECISION_ACTIONS } from './report.js';

const auditLogSchema = new Schema(
  {
    // Who. Name and role are copied so the entry stays true if the account changes.
    actor: {
      staffId: { type: Schema.Types.ObjectId, ref: 'Staff', required: true },
      name: { type: String, required: true },
      role: { type: String, required: true },
    },
    // What
    action: { type: String, enum: DECISION_ACTIONS, required: true },
    reason: { type: String, required: true },
    postId: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reportIds: [{ type: Schema.Types.ObjectId, ref: 'Report' }],
    // State before and after
    before: { type: Schema.Types.Mixed, required: true },
    after: { type: Schema.Types.Mixed, required: true },
    // When
    at: { type: Date, default: Date.now, index: -1 },
  },
  { collection: 'auditLogs' },
);

function refuse(): never {
  throw new Error('The audit log is append-only');
}

auditLogSchema.pre('save', function () {
  if (!this.isNew) refuse();
});
auditLogSchema.pre(
  ['updateOne', 'updateMany', 'replaceOne', 'findOneAndUpdate', 'findOneAndReplace'],
  refuse,
);
auditLogSchema.pre(['deleteOne', 'deleteMany', 'findOneAndDelete'], refuse);

export const AuditLog = model('AuditLog', auditLogSchema);
