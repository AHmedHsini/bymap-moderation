import mongoose from 'mongoose';
import type { CurrentStaff } from '../auth/token.js';
import { HttpError } from '../errors.js';
import { AuditLog } from '../models/audit-log.js';
import { Post } from '../models/post.js';
import { Report, type DecisionAction } from '../models/report.js';
import { User } from '../models/user.js';

export interface Decision {
  action: DecisionAction;
  reason: string;
}

/**
 * Applies a decision to the reported post or its author, closes every open
 * report of that post and writes the audit entry. All of it succeeds or none.
 *
 * If two people decide at the same time, both transactions write to the same
 * reports: MongoDB aborts one, withTransaction runs it again, and the second
 * run finds the report closed and answers 409.
 */
export async function decide(reportId: string, decision: Decision, staff: CurrentStaff) {
  if (decision.action === 'suspend_author' && staff.role !== 'admin') {
    throw new HttpError(403, 'Only an admin can suspend an account');
  }

  return mongoose.connection.withSession((session) =>
    session.withTransaction(async () => {
      const report = await Report.findById(reportId).session(session);
      if (!report) throw new HttpError(404, 'Report not found');
      if (report.status === 'closed') throw new HttpError(409, 'This report is already closed');

      const post = await Post.findById(report.postId).session(session).orFail();
      const author = await User.findById(post.authorId).session(session).orFail();
      const openReports = await Report.find({ postId: post._id, status: 'open' })
        .select('_id')
        .session(session);
      const reportIds = openReports.map((r) => r._id);
      const before = {
        postStatus: post.status,
        authorStatus: author.status,
        openReports: reportIds.length,
      };

      switch (decision.action) {
        case 'dismiss':
          break;
        case 'remove_post':
          post.status = 'removed';
          break;
        case 'warn_author':
        case 'suspend_author':
          // A warning must not lift an existing suspension.
          if (author.status === 'suspended') {
            throw new HttpError(409, 'The author is already suspended');
          }
          author.status = decision.action === 'warn_author' ? 'warned' : 'suspended';
          break;
      }
      await post.save({ session });
      await author.save({ session });

      const decidedAt = new Date();
      await Report.updateMany(
        { _id: { $in: reportIds } },
        { status: 'closed', decision: { ...decision, staffId: staff.id, decidedAt } },
        { session },
      );
      await AuditLog.create(
        [
          {
            actor: { staffId: staff.id, name: staff.name, role: staff.role },
            ...decision,
            postId: post._id,
            authorId: author._id,
            reportIds,
            before,
            after: { postStatus: post.status, authorStatus: author.status, openReports: 0 },
            at: decidedAt,
          },
        ],
        { session },
      );
      return { closedReports: reportIds.length };
    }),
  );
}
