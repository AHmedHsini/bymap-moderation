import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { Post } from '../models/post.js';
import { DECISION_ACTIONS, Report, REPORT_REASONS, REPORT_STATUSES } from '../models/report.js';
import { objectId, pagination } from '../validation.js';
import { decide } from './decide.js';

const listSchema = z.object({
  status: z.enum(REPORT_STATUSES).optional(),
  reason: z.enum(REPORT_REASONS).optional(),
  cityId: objectId.optional(),
  ...pagination,
});

const decisionSchema = z.object({
  action: z.enum(DECISION_ACTIONS),
  reason: z.string().trim().min(3, 'Give a written reason').max(500),
});

export const reportsRouter = Router();

reportsRouter.get('/', async (req, res) => {
  const { page, limit, ...filter } = listSchema.parse(req.query);
  const [items, total] = await Promise.all([
    Report.find(filter)
      .sort({ createdAt: 1, _id: 1 }) // _id keeps pages stable when dates are equal
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('cityId', 'name')
      .populate('postId', 'placeName content status')
      .lean(),
    Report.countDocuments(filter),
  ]);
  res.json({
    items: items.map(({ cityId: city, postId: post, ...report }) => ({ ...report, city, post })),
    total,
    page,
    limit,
  });
});

reportsRouter.get('/:id', async (req, res) => {
  const id = objectId.parse(req.params.id);
  const found = await Report.findById(id)
    .populate('cityId', 'name')
    .populate('reporterId', 'name')
    .populate('decision.staffId', 'name role')
    .lean();
  if (!found) throw new HttpError(404, 'Report not found');

  const { cityId: city, reporterId: reporter, postId, ...report } = found;
  const [post, openReportsOnPost] = await Promise.all([
    Post.findById(postId)
      .populate('authorId', 'name status')
      .populate('zoneId', 'name')
      .lean()
      .orFail(),
    Report.countDocuments({ postId, status: 'open' }),
  ]);
  const { authorId: author, zoneId: zone, cityId: _cityId, ...postFields } = post;
  res.json({ ...report, city, reporter, post: { ...postFields, author, zone }, openReportsOnPost });
});

reportsRouter.post('/:id/decision', async (req, res) => {
  const id = objectId.parse(req.params.id);
  res.json(await decide(id, decisionSchema.parse(req.body), req.staff!));
});
