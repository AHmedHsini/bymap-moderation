import { createApp } from './app.js';
import { config } from './config.js';
import { connectDb } from './db.js';

await connectDb();
createApp().listen(config.PORT, () => {
  console.log(`API ready on http://localhost:${config.PORT}`);
});
