import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { buildPgSslOptions } from '../../server/sqlSslServer.ts';

type AppDrizzleDb = NodePgDatabase<typeof schema>;
type PoolWithLifecycle = Pool & { ending?: boolean; ended?: boolean };

declare global {
  var _postgresPool: Pool | undefined;
  var _drizzleDb: AppDrizzleDb | undefined;
  var _drizzleDbPool: Pool | undefined;
}

export function isSqlConfigured(): boolean {
  return Boolean(
    process.env.SQL_HOST &&
      process.env.SQL_USER &&
      process.env.SQL_DB_NAME
  );
}

function isPoolClosed(pool?: Pool): boolean {
  if (!pool) return true;
  const stateful = pool as PoolWithLifecycle;
  return Boolean(stateful.ended || stateful.ending);
}

const TRANSIENT_PG_CODES = new Set([
  '57P01', // admin_shutdown (scale-to-zero / restart)
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
]);

export function isTransientPgDisconnect(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: string; message?: string; cause?: unknown };
  if (candidate.code && TRANSIENT_PG_CODES.has(candidate.code)) return true;
  const msg = String(candidate.message || '').toLowerCase();
  if (
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('connection terminated due to connection timeout') ||
    msg.includes('server closed the connection unexpectedly') ||
    msg.includes('client has encountered a connection error') ||
    msg.includes('socket hang up') ||
    msg.includes('econnreset')
  ) {
    return true;
  }
  if (candidate.cause && candidate.cause !== err) {
    return isTransientPgDisconnect(candidate.cause);
  }
  return false;
}

export async function withPgRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 1
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientPgDisconnect(err)) {
        await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function buildFreshPool(): Pool {
  const parsedPort = Number.parseInt(String(process.env.SQL_PORT || '5432'), 10);
  const port =
    Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
      ? parsedPort
      : 5432;
  const ssl = buildPgSslOptions({
    sslMode: process.env.SQL_SSL_MODE,
    sslCa: process.env.SQL_SSL_CA,
  });

  const nextPool = new Pool({
    host: process.env.SQL_HOST,
    port,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    ssl,
    max: 10,
    idleTimeoutMillis: 25000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    allowExitOnIdle: true,
  });

  nextPool.on('error', (err) => {
    if (isTransientPgDisconnect(err)) {
      console.warn(
        'Idle SQL pool client closed by remote server; pool will reconnect on next query.'
      );
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    console.error('SQL pool error:', message);
  });

  return nextPool;
}

export const createPool = (): Pool => {
  if (isPoolClosed(global._postgresPool)) {
    const nextPool = buildFreshPool();
    global._postgresPool = nextPool;
    global._drizzleDb = drizzle(nextPool, { schema });
    global._drizzleDbPool = nextPool;
  }
  return global._postgresPool as Pool;
};

export function getDb(): AppDrizzleDb {
  const activePool = createPool();
  if (!global._drizzleDb || global._drizzleDbPool !== activePool) {
    global._drizzleDb = drizzle(activePool, { schema });
    global._drizzleDbPool = activePool;
  }
  return global._drizzleDb;
}

// Live Proxy ensures every module importing `db` always talks to the current
// open Pool, even after `resetPostgresPool()` rotates credentials or SSL mode.
export const db: AppDrizzleDb = new Proxy({} as AppDrizzleDb, {
  get(_target, prop, _receiver) {
    const active = getDb();
    const value = Reflect.get(active as object, prop, active);
    return typeof value === 'function' ? value.bind(active) : value;
  },
  has(_target, prop) {
    return Reflect.has(getDb() as object, prop);
  },
});

export async function resetPostgresPool(): Promise<void> {
  const previousPool = global._postgresPool;
  if (isSqlConfigured()) {
    const nextPool = buildFreshPool();
    global._postgresPool = nextPool;
    global._drizzleDb = drizzle(nextPool, { schema });
    global._drizzleDbPool = nextPool;
  } else {
    global._postgresPool = undefined;
    global._drizzleDb = undefined;
    global._drizzleDbPool = undefined;
  }

  if (previousPool && previousPool !== global._postgresPool && !isPoolClosed(previousPool)) {
    await previousPool.end().catch(() => undefined);
  }
}
