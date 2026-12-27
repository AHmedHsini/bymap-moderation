import { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { disconnectDb } from '../src/db.js';
import { AuditLog } from '../src/models/audit-log.js';
import { Post } from '../src/models/post.js';
import { Report } from '../src/models/report.js';
import { User } from '../src/models/user.js';
import { lastDays } from '../src/stats/routes.js';
import { adminToken, connectEmptyDb, createPost, emptyDb, modToken } from './helpers.js';

const app = createApp();
const get = (path: string, token = modToken) =>
  request(app).get(`/api${path}`).auth(token, { type: 'bearer' });
const decide = (id: Types.ObjectId | string, body: object, token = modToken) =>
  request(app)
    .post(`/api/reports/${String(id)}/decision`)
    .auth(token, { type: 'bearer' })
    .send(body);

beforeAll(connectEmptyDb);
beforeEach(emptyDb);
afterAll(disconnectDb);

describe('queue', () => {
  it('filters by status, reason and city, oldest first, page by page', async () => {
    const sfax = await createPost('Sfax');
    const sousse = await createPost('Sousse');
    const recent = await sfax.report({ createdAt: new Date('2026-12-03') });
    const oldest = await sfax.report({ createdAt: new Date('2026-12-01') });
    await sfax.report({ createdAt: new Date('2026-12-02'), reason: 'hate' });
    await sfax.report({ createdAt: new Date('2026-11-01'), status: 'closed' });
    await sousse.report();

    const query = `/reports?status=open&reason=spam&cityId=${sfax.city.id}&limit=1`;
    const first = await get(query);
    const second = await get(`${query}&page=2`);
    expect(first.body.total).toBe(2);
    expect(first.body.items.map((r: { _id: string }) => r._id)).toEqual([oldest.id]);
    expect(second.body.items.map((r: { _id: string }) => r._id)).toEqual([recent.id]);
    expect(first.body.items[0]).toMatchObject({
      city: { name: 'Sfax' },
      post: { placeName: 'Café' },
    });
  });

  it('shows a report with its post and author', async () => {
    const { report } = await createPost('Sfax');
    const res = await get(`/reports/${(await report()).id}`);
    expect(res.body).toMatchObject({
      reporter: { name: 'Reporter' },
      post: {
        content: 'Promo',
        author: { name: 'Author', status: 'active' },
        zone: { name: 'Centre' },
      },
      openReportsOnPost: 1,
    });
  });

  it('answers 401 without a token, 400 for a bad id or filter, 404 for an unknown report', async () => {
    expect((await request(app).get('/api/reports')).status).toBe(401);
    expect((await get('/reports/abc')).status).toBe(400);
    expect((await get('/reports?status=maybe')).status).toBe(400);
    expect((await get('/reports/000000000000000000000000')).status).toBe(404);
  });
});

describe('decision', () => {
  it('removes the post, closes all its open reports and logs before and after', async () => {
    const { post, report } = await createPost('Sfax');
    const other = await createPost('Sousse');
    const first = await report();
    await report({ reason: 'scam' });
    const unrelated = await other.report();

    const res = await decide(first.id, { action: 'remove_post', reason: 'Arnaque confirmée' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ closedReports: 2 });
    expect((await Post.findById(post._id))?.status).toBe('removed');
    expect(await Report.countDocuments({ postId: post._id, status: 'open' })).toBe(0);
    expect((await Report.findById(unrelated._id))?.status).toBe('open');

    const logs = await get('/audit-logs', adminToken);
    expect(logs.body.total).toBe(1);
    expect(logs.body.items[0]).toMatchObject({
      actor: { name: 'Mod', role: 'moderator' },
      action: 'remove_post',
      reason: 'Arnaque confirmée',
      before: { postStatus: 'published', openReports: 2 },
      after: { postStatus: 'removed', openReports: 0 },
    });
  });

  it('requires a written reason', async () => {
    const { report } = await createPost('Sfax');
    const { id } = await report();
    expect((await decide(id, { action: 'dismiss' })).status).toBe(400);
    expect((await decide(id, { action: 'dismiss', reason: '    ' })).status).toBe(400);
    expect((await Report.findById(id))?.status).toBe('open');
  });

  it('lets only an admin suspend an author', async () => {
    const { author, report } = await createPost('Sfax');
    const { id } = await report();
    const body = { action: 'suspend_author', reason: 'Récidive' };

    expect((await decide(id, body)).status).toBe(403);
    expect((await User.findById(author._id))?.status).toBe('active');
    expect(await AuditLog.countDocuments()).toBe(0);

    expect((await decide(id, body, adminToken)).status).toBe(200);
    expect((await User.findById(author._id))?.status).toBe('suspended');
  });

  it('does not let a warning lift a suspension', async () => {
    const { author, report } = await createPost('Sfax');
    await User.updateOne({ _id: author._id }, { status: 'suspended' });
    const { id } = await report();
    expect((await decide(id, { action: 'warn_author', reason: 'Rappel' })).status).toBe(409);
    expect((await User.findById(author._id))?.status).toBe('suspended');
    expect((await Report.findById(id))?.status).toBe('open');
  });

  it('accepts only one of several simultaneous decisions', async () => {
    const { report } = await createPost('Sfax');
    const { id } = await report();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => decide(id, { action: 'dismiss', reason: 'Conforme' })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409]);
    expect(await AuditLog.countDocuments()).toBe(1);
  });
});

describe('audit log', () => {
  it('is hidden from moderators and has no route to change it', async () => {
    expect((await get('/audit-logs')).status).toBe(403);
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      const call = request(app)[method]('/api/audit-logs');
      const res = await call.auth(adminToken, { type: 'bearer' });
      expect(res.status).toBe(404);
    }
  });
});

describe('statistics', () => {
  it('counts by day and city, with the average handling time', async () => {
    const sfax = await createPost('Sfax');
    const sousse = await createPost('Sousse');
    const noon = new Date(`${lastDays(2)[0]}T12:00:00+01:00`); // yesterday in Tunis
    const closed = (hours: number) => ({
      createdAt: new Date(noon.getTime() - hours * 3_600_000),
      status: 'closed',
      decision: { action: 'dismiss', reason: 'ok', staffId: sfax.author._id, decidedAt: noon },
    });
    await sfax.report(closed(2));
    await sfax.report(closed(4));
    await sousse.report({ createdAt: noon });

    const { body } = await get('/stats?days=2');
    expect(body.total).toEqual({ received: 3, handled: 2, averageHandlingHours: 3 });
    expect(body.byDay).toEqual([
      { day: lastDays(2)[0], received: 3, handled: 2 },
      { day: lastDays(2)[1], received: 0, handled: 0 },
    ]);
    expect(body.byCity).toMatchObject([
      { city: { name: 'Sfax' }, received: 2, handled: 2, averageHandlingHours: 3 },
      { city: { name: 'Sousse' }, received: 1, handled: 0, averageHandlingHours: null },
    ]);

    const filtered = await get(`/stats?days=2&cityId=${sousse.city.id}`);
    expect(filtered.body.total.received).toBe(1);
  });

  it('uses the Tunis calendar day, not UTC', () => {
    expect(lastDays(1, new Date('2026-12-31T23:30:00Z'))).toEqual(['2027-01-01']);
  });
});
