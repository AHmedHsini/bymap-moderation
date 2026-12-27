import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Test files share one database, so they run one after another.
    fileParallelism: false,
    env: {
      MONGODB_URI:
        process.env.TEST_MONGODB_URI ??
        'mongodb://127.0.0.1:27018/bymap_test?directConnection=true',
      JWT_SECRET: 'test-only-secret-that-is-long-enough-123',
    },
  },
});
