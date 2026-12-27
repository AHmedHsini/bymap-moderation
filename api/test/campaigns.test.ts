import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { fitsCap } from '../src/campaigns/schedule.js';
import { disconnectDb } from '../src/db.js';
import { Campaign, Notification } from '../src/models/campaign.js';
import { Zone } from '../src/models/geo.js';
import { User } from '../src/models/user.js';
import { adminToken, connectEmptyDb, createPost, emptyDb, modToken } from './helpers.js';

const app = createApp();
const get = (path: string, token = adminToken) =>
  request(app).get(`/api/campaigns${path}`).auth(token, { type: 'bearer' });
const create = (body: object, token = adminToken) =>
  request(app).post('/api/campaigns').auth(token, { type: 'bearer' }).send(body);

/** 12:00 in Tunis, in two days: never in the quiet hours. */
const noon = `${new Date(Date.now() + 2 * 24 * 3_600_000).toISOString().slice(0, 10)}T12:00:00+01:00`;
const text = { title: 'Marché', message: 'Le marché ouvre à 8 h.', requestedAt: noon };

beforeAll(connectEmptyDb);
beforeEach(emptyDb);
afterAll(disconnectDb);

describe('campaigns', () => {
  it('are for admins only', async () => {
    const { city } = await createPost('Sfax');
    expect((await get('', modToken)).status).toBe(403);
    expect((await create({ ...text, cityId: city.id }, modToken)).status).toBe(403);
    expect(await Campaign.countDocuments()).toBe(0);
  });

  it('target a city or one zone, without suspended accounts', async () => {
    const { city, author } = await createPost('Sfax'); // two people in "Centre"
    await createPost('Sousse');
    const port = await Zone.create({ name: 'Port', cityId: city._id });
    await User.create({ name: 'Voisin', cityId: city._id, zoneId: port._id });
    await author.updateOne({ status: 'suspended' });

    expect((await get(`/audience?cityId=${city.id}`)).body).toEqual({ audience: 2 });
    const whole = await create({ ...text, cityId: city.id });
    expect(whole.status).toBe(201);
    expect(whole.body.audience).toBe(2);

    const zone = await create({ ...text, cityId: city.id, zoneId: port.id });
    const plan = await get(`/${zone.body._id}/plan`);
    expect(plan.body.items).toHaveLength(1);
    expect(plan.body.items[0]).toMatchObject({
      user: { name: 'Voisin' },
      zone: { name: 'Port' },
      delay: 'none',
    });
    expect(new Date(plan.body.items[0].sendAt)).toEqual(new Date(noon));
  });

  it('delay the third campaign of the day', async () => {
    const { city } = await createPost('Sfax');
    await create({ ...text, cityId: city.id });
    await create({ ...text, cityId: city.id });
    const third = await create({ ...text, cityId: city.id });
    expect(third.body.delayed).toEqual({ quietHours: 0, cap: 2 });
  });

  it('respect the cap when created at the same time', async () => {
    const { city, author } = await createPost('Sfax');
    const results = await Promise.all(
      Array.from({ length: 4 }, () => create({ ...text, cityId: city.id })),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);

    const [first, ...others] = (await Notification.find({ userId: author._id })).map(
      (n) => n.sendAt,
    );
    expect(others).toHaveLength(3);
    expect(fitsCap(first!, others)).toBe(true);
  });

  it('refuse a past date, a zone of another city and an empty audience', async () => {
    const { city } = await createPost('Sfax');
    const elsewhere = await Zone.create({
      name: 'Port',
      cityId: (await createPost('Sousse')).city._id,
    });
    const empty = await Zone.create({ name: 'Vide', cityId: city._id });
    const refused = [
      { ...text, cityId: city.id, requestedAt: '2026-01-01T12:00:00+01:00' },
      { ...text, cityId: city.id, zoneId: elsewhere.id },
      { ...text, cityId: city.id, zoneId: empty.id },
    ];
    for (const body of refused) expect((await create(body)).status).toBe(400);
    expect(await Campaign.countDocuments()).toBe(0);
  });
});
