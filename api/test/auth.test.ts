import bcrypt from 'bcryptjs';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { requireAuth, requireRole } from '../src/auth/middleware.js';
import { disconnectDb } from '../src/db.js';
import { errorHandler } from '../src/errors.js';
import { AuditLog } from '../src/models/audit-log.js';
import { Staff } from '../src/models/staff.js';
import { connectEmptyDb } from './helpers.js';

const app = createApp();
const password = 'a-test-password';

const login = (email: string, pass = password) =>
  request(app).post('/api/auth/login').send({ email, password: pass });

beforeAll(async () => {
  await connectEmptyDb();
  const passwordHash = await bcrypt.hash(password, 4);
  await Staff.create([
    { email: 'admin@demo.test', name: 'Admin', role: 'admin', passwordHash },
    { email: 'mod@demo.test', name: 'Mod', role: 'moderator', passwordHash },
  ]);
});

afterAll(disconnectDb);

describe('login', () => {
  it('returns a token that identifies the account, without the password hash', async () => {
    const res = await login('Admin@demo.test');
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');

    const me = await request(app).get('/api/auth/me').auth(res.body.token, { type: 'bearer' });
    expect(me.body).toMatchObject({ name: 'Admin', role: 'admin' });
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await login('admin@demo.test', 'nope');
    const unknown = await login('nobody@demo.test');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('rejects a body that is not text, such as a MongoDB operator', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: { $ne: null }, password });
    expect(res.status).toBe(400);
  });
});

describe('access control', () => {
  it('refuses a missing or forged token', async () => {
    const forged = jwt.sign({ sub: 'x', name: 'X', role: 'admin' }, 'another-secret');
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const res = await request(app).get('/api/auth/me').auth(forged, { type: 'bearer' });
    expect(res.status).toBe(401);
  });

  it('lets an admin through an admin-only route and refuses a moderator', async () => {
    const guarded = express();
    guarded.get('/admin', requireAuth, requireRole('admin'), (_req, res) => {
      res.sendStatus(204);
    });
    guarded.use(errorHandler);

    const status = async (email: string) => {
      const { token } = (await login(email)).body;
      return (await request(guarded).get('/admin').auth(token, { type: 'bearer' })).status;
    };
    expect(await status('admin@demo.test')).toBe(204);
    expect(await status('mod@demo.test')).toBe(403);
  });
});

describe('audit log', () => {
  it('cannot be updated or deleted through the model', async () => {
    const id = new mongoose.Types.ObjectId();
    const entry = await AuditLog.create({
      actor: { staffId: id, name: 'Admin', role: 'admin' },
      action: 'dismiss',
      reason: 'ok',
      postId: id,
      authorId: id,
      reportIds: [id],
      before: { openReports: 1 },
      after: { openReports: 0 },
    });
    await expect(AuditLog.updateOne({ _id: entry._id }, { reason: 'x' })).rejects.toThrow(
      'append-only',
    );
    await expect(AuditLog.deleteMany({})).rejects.toThrow('append-only');
    await expect(entry.deleteOne()).rejects.toThrow('append-only');
    entry.reason = 'x';
    await expect(entry.save()).rejects.toThrow('append-only');
    expect(await AuditLog.countDocuments({ reason: 'ok' })).toBe(1);
  });
});
