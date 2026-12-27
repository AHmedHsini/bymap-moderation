import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { City } from '../models/geo.js';
import { Report } from '../models/report.js';
import { objectId } from '../validation.js';

const TIME_ZONE = 'Africa/Tunis';
const DAY = 24 * 3_600_000;

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(30),
  cityId: objectId.optional(),
});

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The last `count` calendar days in Tunis, oldest first, as YYYY-MM-DD. */
export function lastDays(count: number, now = new Date()): string[] {
  return Array.from({ length: count }, (_, i) =>
    dayFormat.format(new Date(now.getTime() - (count - 1 - i) * DAY)),
  );
}

interface DayCityRow {
  _id: { day: string; cityId: Types.ObjectId };
  count: number;
  totalMs?: number;
}

export const statsRouter = Router();

/**
 * "Received" counts reports by creation date, "handled" by decision date.
 * cityId filters the daily series; byCity always covers every city.
 */
statsRouter.get('/', async (req, res) => {
  const { days, cityId } = querySchema.parse(req.query);
  const dayList = lastDays(days);
  // Tunisia is UTC+1 all year, with no daylight saving time.
  const since = new Date(`${dayList[0]}T00:00:00+01:00`);

  const groupBy = (field: string) => ({
    day: { $dateToString: { date: field, format: '%Y-%m-%d', timezone: TIME_ZONE } },
    cityId: '$cityId',
  });
  const [cities, received, handled] = await Promise.all([
    City.find().sort({ name: 1 }).select('name').lean(),
    Report.aggregate<DayCityRow>([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: groupBy('$createdAt'), count: { $sum: 1 } } },
    ]),
    Report.aggregate<DayCityRow>([
      { $match: { status: 'closed', 'decision.decidedAt': { $gte: since } } },
      {
        $group: {
          _id: groupBy('$decision.decidedAt'),
          count: { $sum: 1 },
          totalMs: { $sum: { $subtract: ['$decision.decidedAt', '$createdAt'] } },
        },
      },
    ]),
  ]);

  const inCity = (id?: string) => (row: DayCityRow) => !id || row._id.cityId.equals(id);
  const count = (rows: DayCityRow[]) => rows.reduce((sum, row) => sum + row.count, 0);
  const summary = (id?: string) => {
    const done = handled.filter(inCity(id));
    const totalMs = done.reduce((sum, row) => sum + (row.totalMs ?? 0), 0);
    return {
      received: count(received.filter(inCity(id))),
      handled: count(done),
      // null, not 0, when nothing was handled
      averageHandlingHours: done.length ? totalMs / count(done) / 3_600_000 : null,
    };
  };

  res.json({
    timeZone: TIME_ZONE,
    total: summary(cityId),
    byDay: dayList.map((day) => {
      const onDay = (row: DayCityRow) => row._id.day === day && inCity(cityId)(row);
      return {
        day,
        received: count(received.filter(onDay)),
        handled: count(handled.filter(onDay)),
      };
    }),
    byCity: cities.map((city) => ({ city, ...summary(city._id.toString()) })),
  });
});
