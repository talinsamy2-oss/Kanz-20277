import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';
import { buildPgSslOptions } from '../../server/sqlSslServer.ts';

dotenv.config();

const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const user = process.env.SQL_ADMIN_USER;
const password = process.env.SQL_ADMIN_PASSWORD;

if (!sqlHost) {
  throw new Error('SQL_HOST must be set in environment variables.');
}
if (!sqlDbName) {
  throw new Error('SQL_DB_NAME must be set in environment variables.');
}
if (!user) {
  throw new Error('SQL_ADMIN_USER must be set in environment variables.');
}
if (!password) {
  throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');
}

const parsedPort = Number.parseInt(String(process.env.SQL_PORT || '5432'), 10);
const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 5432;
const ssl = buildPgSslOptions({
  sslMode: process.env.SQL_SSL_MODE,
  sslCa: process.env.SQL_SSL_CA,
});

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: sqlHost,
    port,
    user,
    password,
    database: sqlDbName,
    ssl: ssl === false ? false : {
      rejectUnauthorized: Boolean(ssl.rejectUnauthorized),
      ca: typeof ssl.ca === 'string' ? ssl.ca : undefined,
    },
  },
  verbose: true,
});
