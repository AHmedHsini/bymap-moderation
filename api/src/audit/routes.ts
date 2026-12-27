import { Router } from 'express';
import { z } from 'zod';
import { AuditLog } from '../models/audit-log.js';
import { pagination } from '../validation.js';

const listSchema = z.object(pagination);

/** Read-only on purpose: no route changes or deletes an entry. */
export const auditRouter = Router();

auditRouter.get('/', async (req, res) => {
  const { page, limit } = listSchema.parse(req.query);
  const [items, total] = await Promise.all([
    AuditLog.find()
      .sort({ at: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('postId', 'placeName')
      .populate('authorId', 'name')
      .lean(),
    AuditLog.countDocuments(),
  ]);
  res.json({
    items: items.map(({ postId: post, authorId: author, ...entry }) => ({
      ...entry,
      post,
      author,
    })),
    total,
    page,
    limit,
  });
});
