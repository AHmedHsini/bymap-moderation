import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { Campaign, Notification } from '../models/campaign.js';
import { User } from '../models/user.js';
import { objectId, pagination } from '../validation.js';
import { audienceFilter, planCampaign } from './plan.js';
import { DAY } from './schedule.js';

const targetSchema = z.object({ cityId: objectId, zoneId: objectId.optional() });
const listSchema = z.object(pagination);

const campaignSchema = targetSchema.extend({
  title: z.string().trim().min(3).max(80),
  message: z.string().trim().min(3).max(200),
  // Without a date, the campaign starts now.
  requestedAt: z.iso
    .datetime({ offset: true })
    .transform((s) => new Date(s))
    .refine((d) => d.getTime() > Date.now() - 60_000, 'The date is in the past')
    .refine((d) => d.getTime() < Date.now() + 90 * DAY, 'The date is more than 90 days away')
    .optional(),
});

export const campaignsRouter = Router();

campaignsRouter.get('/audience', async (req, res) => {
  const target = targetSchema.parse(req.query);
  res.json({ audience: await User.countDocuments(audienceFilter(target)) });
});

campaignsRouter.get('/', async (req, res) => {
  const { page, limit } = listSchema.parse(req.query);
  const [items, total] = await Promise.all([
    Campaign.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('cityId', 'name')
      .populate('zoneId', 'name')
      .lean(),
    Campaign.countDocuments(),
  ]);
  res.json({
    items: items.map(({ cityId: city, zoneId: zone, ...campaign }) => ({
      ...campaign,
      city,
      zone,
    })),
    total,
    page,
    limit,
  });
});

campaignsRouter.post('/', async (req, res) => {
  const { requestedAt = new Date(), ...body } = campaignSchema.parse(req.body);
  const campaign = await planCampaign({ ...body, requestedAt }, req.staff!);
  res.status(201).json({
    _id: campaign._id,
    audience: campaign.audience,
    delayed: campaign.delayed,
  });
});

/** The send plan, in sending order. */
campaignsRouter.get('/:id/plan', async (req, res) => {
  const campaignId = objectId.parse(req.params.id);
  const { page, limit } = listSchema.parse(req.query);
  if (!(await Campaign.exists({ _id: campaignId }))) throw new HttpError(404, 'Campaign not found');
  const [items, total] = await Promise.all([
    Notification.find({ campaignId })
      .sort({ sendAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('userId sendAt delay')
      .populate({
        path: 'userId',
        select: 'name zoneId',
        populate: { path: 'zoneId', select: 'name' },
      })
      .lean(),
    Notification.countDocuments({ campaignId }),
  ]);
  res.json({
    items: items.map(({ userId, ...line }) => {
      const { zoneId: zone, ...user } = userId as unknown as {
        _id: unknown;
        name: string;
        zoneId: unknown;
      };
      return { ...line, user, zone };
    }),
    total,
    page,
    limit,
  });
});
