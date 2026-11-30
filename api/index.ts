import fs from 'fs';
import path from 'path';

// Copy seeded SQLite DB to writable /tmp on Vercel serverless cold start
const tmpDb = '/tmp/dev.db';
const sourceDb = path.resolve(process.cwd(), 'backend/prisma/dev.db');
if (!fs.existsSync(tmpDb) && fs.existsSync(sourceDb)) {
  fs.copyFileSync(sourceDb, tmpDb);
}

process.env.DATABASE_URL = `file:${tmpDb}`;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'order2audit_vercel_secret_2026';

// Import Express app after DATABASE_URL is configured
// eslint-disable-next-line @typescript-eslint/no-var-requires
const app = require('../backend/src/app').default;

export default app;
