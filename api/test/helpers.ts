import mongoose, { Types } from 'mongoose';
import { signToken } from '../src/auth/token.js';
import { connectDb } from '../src/db.js';
import { City, Zone } from '../src/models/geo.js';
import { Post } from '../src/models/post.js';
import { Report } from '../src/models/report.js';
import { User } from '../src/models/user.js';

/** Goes through the driver, because the audit model refuses deletions. */
export async function emptyDb(): Promise<void> {
  await Promise.all(Object.values(mongoose.models).map((m) => m.collection.deleteMany({})));
}

export async function connectEmptyDb(): Promise<void> {
  if (!process.env.MONGODB_URI?.includes('_test')) throw new Error('Tests need a *_test database');
  await connectDb();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await emptyDb();
}

export const adminToken = signToken({
  id: new Types.ObjectId().toString(),
  name: 'Admin',
  role: 'admin',
});
export const modToken = signToken({
  id: new Types.ObjectId().toString(),
  name: 'Mod',
  role: 'moderator',
});

/** One city with an author, a reporter and a post. */
export async function createPost(cityName: string) {
  const city = await City.create({ name: cityName });
  const place = {
    cityId: city._id,
    zoneId: (await Zone.create({ name: 'Centre', cityId: city._id }))._id,
  };
  const author = await User.create({ name: 'Author', ...place });
  const reporter = await User.create({ name: 'Reporter', ...place });
  const post = await Post.create({
    ...place,
    authorId: author._id,
    placeName: 'Café',
    content: 'Promo',
  });
  const report = (fields: object = {}) =>
    Report.create({
      postId: post._id,
      cityId: city._id,
      reporterId: reporter._id,
      reason: 'spam',
      ...fields,
    });
  return { city, author, post, report };
}
