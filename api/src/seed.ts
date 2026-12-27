/**
 * Fills the database with synthetic data. It DELETES the current database first,
 * unless it is run with --if-empty and data is already there.
 * The random generator has a fixed seed: every run gives the same data set,
 * with dates relative to now.
 */
import bcrypt from 'bcryptjs';
import mongoose, { Types } from 'mongoose';
import { z } from 'zod';
import './config.js';
import { planCampaign } from './campaigns/plan.js';
import { connectDb, disconnectDb } from './db.js';
import { AuditLog } from './models/audit-log.js';
import { City, Zone } from './models/geo.js';
import { Post } from './models/post.js';
import { Report, REPORT_REASONS, type DecisionAction } from './models/report.js';
import { Staff } from './models/staff.js';
import { User } from './models/user.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// mulberry32: a small seeded generator, enough for demo data.
let state = 2027;
function random(): number {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
const id = () => new Types.ObjectId();

const PLACES: Record<string, string[]> = {
  'Sidi Bouzid': ['Centre-ville', 'Cité Ennour', 'Cité El Khadra', 'Route de Gafsa'],
  Sfax: ['Médina', 'Sakiet Ezzit', 'Route de Tunis'],
  Sousse: ['Médina', 'Khezama', 'Sahloul'],
};
const FIRST_NAMES = [
  'Amine',
  'Yasmine',
  'Sami',
  'Rania',
  'Karim',
  'Ines',
  'Walid',
  'Salma',
  'Nizar',
  'Mouna',
];
const LAST_NAMES = ['Démo', 'Exemple', 'Test', 'Fictif', 'Modèle'];
const SHOPS = [
  'Café du Coin',
  'Pizzeria Étoile',
  'Librairie Centrale',
  'Salon Jasmin',
  'Épicerie du Marché',
];
const TEXTS = [
  '-20 % sur tout le menu ce week-end.',
  'Nouveaux horaires : ouvert jusqu’à 22 h.',
  'Gagnez un téléphone, envoyez vos coordonnées en message privé !',
  'Coupon valable jusqu’à la fin du mois.',
  'Travaux dans la rue, accès par l’arrière.',
];
const DECISION_REASONS: Record<DecisionAction, string> = {
  dismiss: 'Contenu conforme aux règles.',
  remove_post: 'Publication trompeuse.',
  warn_author: 'Premier manquement, rappel des règles.',
  suspend_author: 'Manquements répétés.',
};

const passwords = z
  .object({
    SEED_ADMIN_PASSWORD: z.string().min(8),
    SEED_MODERATOR_PASSWORD: z.string().min(8),
  })
  .parse(process.env);

if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production');

const now = Date.now();

const staff = [
  {
    _id: id(),
    email: 'admin@demo.test',
    name: 'Admin Démo',
    role: 'admin' as const,
    passwordHash: await bcrypt.hash(passwords.SEED_ADMIN_PASSWORD, 10),
  },
  {
    _id: id(),
    email: 'moderateur@demo.test',
    name: 'Modérateur Démo',
    role: 'moderator' as const,
    passwordHash: await bcrypt.hash(passwords.SEED_MODERATOR_PASSWORD, 10),
  },
];
const [admin, moderator] = staff as [(typeof staff)[0], (typeof staff)[0]];

const cities = Object.keys(PLACES).map((name) => ({ _id: id(), name }));
const zones = cities.flatMap((city) =>
  PLACES[city.name]!.map((name) => ({ _id: id(), name, cityId: city._id })),
);

const users = Array.from({ length: 50 }, (_, i) => {
  const zone = zones[i % zones.length]!;
  return {
    _id: id(),
    name: `${FIRST_NAMES[i % 10]} ${LAST_NAMES[Math.floor(i / 10)]}`,
    cityId: zone.cityId,
    zoneId: zone._id,
    status: 'active',
    createdAt: new Date(now - (60 + random() * 300) * DAY),
  };
});

const posts = Array.from({ length: 200 }, () => {
  const author = pick(users);
  return {
    _id: id(),
    authorId: author._id,
    cityId: author.cityId,
    zoneId: author.zoneId,
    placeName: pick(SHOPS),
    content: pick(TEXTS),
    status: 'published',
    // Older than every report, so nothing is reported before it exists.
    createdAt: new Date(now - (31 + random() * 29) * DAY),
  };
});

// 60 reports on 40 posts: the first 20 of them get a second report.
const reports = Array.from({ length: 60 }, (_, i) => {
  const post = posts[i % 40]!;
  return {
    _id: id(),
    postId: post._id,
    cityId: post.cityId,
    reporterId: pick(users.filter((u) => !u._id.equals(post.authorId)))._id,
    reason: pick(REPORT_REASONS),
    comment: '',
    status: 'open',
    decision: undefined as
      | { action: DecisionAction; reason: string; staffId: Types.ObjectId; decidedAt: Date }
      | undefined,
    // 29 x 24 h back, so that all of them fall within 30 calendar days.
    createdAt: new Date(now - random() * 29 * DAY),
  };
});

// Handle part of the older cases, in date order, following the same rules as the API.
const cases = posts
  .slice(0, 40)
  .map((post) => {
    const own = reports.filter((r) => r.postId.equals(post._id));
    const last = Math.max(...own.map((r) => r.createdAt.getTime()));
    return { post, own, last, decidedAt: new Date(last + (1 + random() * 47) * HOUR) };
  })
  .filter((c) => c.last < now - 3 * DAY && random() < 0.7)
  .sort((a, b) => a.decidedAt.getTime() - b.decidedAt.getTime());

const auditLogs = cases.map(({ post, own, decidedAt }) => {
  const author = users.find((u) => u._id.equals(post.authorId))!;
  const action = pick<DecisionAction>(
    author.status === 'suspended'
      ? ['dismiss', 'remove_post']
      : ['dismiss', 'dismiss', 'remove_post', 'remove_post', 'warn_author', 'suspend_author'],
  );
  const actor = action === 'suspend_author' ? admin : pick([admin, moderator]);
  const reason = DECISION_REASONS[action];
  const before = { postStatus: post.status, authorStatus: author.status, openReports: own.length };

  if (action === 'remove_post') post.status = 'removed';
  if (action === 'warn_author') author.status = 'warned';
  if (action === 'suspend_author') author.status = 'suspended';
  for (const report of own) {
    report.status = 'closed';
    report.decision = { action, reason, staffId: actor._id, decidedAt };
  }

  return {
    actor: { staffId: actor._id, name: actor.name, role: actor.role },
    action,
    reason,
    postId: post._id,
    authorId: author._id,
    reportIds: own.map((r) => r._id),
    before,
    after: { postStatus: post.status, authorStatus: author.status, openReports: 0 },
    at: decidedAt,
  };
});

await connectDb();
// Used by Docker Compose, so that restarting keeps the data.
if (process.argv.includes('--if-empty') && (await Staff.exists({}))) {
  console.log('The database already has data: nothing changed.');
  await disconnectDb();
  process.exit(0);
}
await mongoose.connection.dropDatabase();
for (const model of Object.values(mongoose.models)) await model.createIndexes();
await Staff.insertMany(staff);
await City.insertMany(cities);
await Zone.insertMany(zones);
await User.insertMany(users);
await Post.insertMany(posts);
await Report.insertMany(reports);
await AuditLog.insertMany(auditLogs);

// Two campaigns requested earlier today: the Centre-ville zone has reached its cap,
// so a new campaign on Sidi Bouzid shows the delay.
const sidiBouzid = cities[0]!;
const adminStaff = { id: admin._id.toString(), name: admin.name, role: admin.role };
await planCampaign(
  {
    title: 'Marché du samedi',
    message: 'Le marché ouvre à 8 h.',
    cityId: sidiBouzid._id.toString(),
    requestedAt: new Date(now - 3 * HOUR),
  },
  adminStaff,
);
await planCampaign(
  {
    title: 'Rue fermée',
    message: 'Travaux au centre-ville.',
    cityId: sidiBouzid._id.toString(),
    zoneId: zones[0]!._id.toString(),
    requestedAt: new Date(now - 2 * HOUR),
  },
  adminStaff,
);

const open = reports.filter((r) => r.status === 'open').length;
console.log(
  `Seeded ${cities.length} cities, ${zones.length} zones, ${users.length} users, ` +
    `${posts.length} posts, ${reports.length} reports (${open} open), ${auditLogs.length} audit entries.`,
);
console.log(
  `Accounts: ${staff.map((s) => `${s.email} (${s.role})`).join(', ')}. Passwords: see .env`,
);
await disconnectDb();
