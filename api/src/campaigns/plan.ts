import mongoose, { Types } from 'mongoose';
import type { CurrentStaff } from '../auth/token.js';
import { HttpError } from '../errors.js';
import { Campaign, Notification } from '../models/campaign.js';
import { City, Zone } from '../models/geo.js';
import { User } from '../models/user.js';
import { DAY, schedule } from './schedule.js';

export interface Target {
  cityId: string;
  zoneId?: string | undefined;
}

export interface CampaignRequest extends Target {
  title: string;
  message: string;
  requestedAt: Date;
}

/** Everyone in the city or zone, except suspended accounts. */
export function audienceFilter({ cityId, zoneId }: Target) {
  return { cityId, ...(zoneId && { zoneId }), status: { $ne: 'suspended' as const } };
}

/** Saves the campaign with one planned notification per person. All of it succeeds or none. */
export async function planCampaign(request: CampaignRequest, staff: CurrentStaff) {
  const { cityId, zoneId, requestedAt } = request;

  return mongoose.connection.withSession((session) =>
    session.withTransaction(async () => {
      // Writing to the city makes two campaigns on it conflict: MongoDB runs the
      // second one again, and it then sees the first one's notifications in the cap.
      const city = await City.findByIdAndUpdate(
        cityId,
        { $inc: { campaignCount: 1 } },
        { session },
      );
      if (!city) throw new HttpError(400, 'Unknown city');
      if (zoneId && !(await Zone.exists({ _id: zoneId, cityId }).session(session))) {
        throw new HttpError(400, 'This zone is not in this city');
      }

      const users = await User.find(audienceFilter(request)).select('_id').session(session).lean();
      if (!users.length) throw new HttpError(400, 'Nobody to notify here');

      // Older notifications can no longer share a 24 h window with a new one.
      const known = await Notification.find({
        userId: { $in: users.map((u) => u._id) },
        sendAt: { $gt: new Date(requestedAt.getTime() - DAY) },
      })
        .select('userId sendAt')
        .session(session)
        .lean();
      const byUser = Map.groupBy(known, (n) => n.userId.toString());

      const campaignId = new Types.ObjectId();
      const plan = users.map(({ _id }) => ({
        campaignId,
        userId: _id,
        ...schedule(
          requestedAt,
          (byUser.get(_id.toString()) ?? []).map((n) => n.sendAt),
        ),
      }));

      const [campaign] = await Campaign.create(
        [
          {
            _id: campaignId,
            ...request,
            audience: plan.length,
            delayed: {
              quietHours: plan.filter((n) => n.delay === 'quiet_hours').length,
              cap: plan.filter((n) => n.delay === 'cap').length,
            },
            createdBy: { staffId: staff.id, name: staff.name },
          },
        ],
        { session },
      );
      await Notification.insertMany(plan, { session });
      return campaign!;
    }),
  );
}
