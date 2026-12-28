import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const rootDir = process.cwd();
const pgMigrationPath = path.join(rootDir, 'drizzle', '0000_material_speedball.sql');
const jsonDbPath = path.join(rootDir, 'data', 'platform-db.json');
const outDir = path.join(rootDir, 'data', 'd1-export');

function camelToSnake(str) {
  return str.replace(/([A-Z])/g, '_$1').toLowerCase();
}

function sqlLiteral(value) {
  if (value === undefined || value === null) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'object') {
    return `'${JSON.stringify(value).replace(/'/g, "''")}'`;
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

function convertPgStatementToSqlite(rawStmt) {
  const stmt = rawStmt.trim().replace(/;+$/, '');
  if (!stmt) return null;
  if (/^ALTER TABLE\b/i.test(stmt)) {
    // SQLite/D1 does not support ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY
    return null;
  }

  let sql = stmt
    .replace(/\bdouble precision\b/gi, 'REAL')
    .replace(/\bjsonb\b/gi, 'TEXT')
    .replace(/\bboolean\b/gi, 'INTEGER')
    .replace(/\binteger\b/gi, 'INTEGER')
    .replace(/\bDEFAULT\s+true\b/gi, 'DEFAULT 1')
    .replace(/\bDEFAULT\s+false\b/gi, 'DEFAULT 0')
    .replace(/\s+USING\s+btree\b/gi, '');

  if (/^CREATE TABLE\s+"/i.test(sql)) {
    sql = sql.replace(/^CREATE TABLE\s+/i, 'CREATE TABLE IF NOT EXISTS ');
  } else if (/^CREATE UNIQUE INDEX\s+"/i.test(sql)) {
    sql = sql.replace(/^CREATE UNIQUE INDEX\s+/i, 'CREATE UNIQUE INDEX IF NOT EXISTS ');
  } else if (/^CREATE INDEX\s+"/i.test(sql)) {
    sql = sql.replace(/^CREATE INDEX\s+/i, 'CREATE INDEX IF NOT EXISTS ');
  }

  return `${sql};`;
}

const pgSql = fs.readFileSync(pgMigrationPath, 'utf8');
const schemaStatements = pgSql
  .split('--> statement-breakpoint')
  .map(convertPgStatementToSqlite)
  .filter(Boolean);

// Include sovereign_training_entries if present in platform-db.json
schemaStatements.push(
  'CREATE TABLE IF NOT EXISTS "sovereign_training_entries" ("id" text PRIMARY KEY NOT NULL, "domain" text, "trigger_keywords" text, "question_or_prompt" text, "answer_template" text, "suggested_title" text, "promo_hint" text, "active" INTEGER DEFAULT 1 NOT NULL, "priority" INTEGER DEFAULT 0 NOT NULL, "created_at" text);'
);

const schemaSql = `-- Generated for Cloudflare D1 (kanz-db) from drizzle/0000_material_speedball.sql\n${schemaStatements.join('\n')}\n`;

// Validate schema and inspect real column names via node:sqlite
const sqlite = new DatabaseSync(':memory:');
for (const stmt of schemaStatements) {
  sqlite.exec(stmt);
}

const tableColumns = new Map();
const tablesRes = sqlite
  .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
  .all();

for (const row of tablesRes) {
  const cols = sqlite
    .prepare(`PRAGMA table_info("${row.name}")`)
    .all()
    .map((c) => c.name);
  tableColumns.set(row.name, new Set(cols));
}

const data = JSON.parse(fs.readFileSync(jsonDbPath, 'utf8'));

const COLLECTION_TABLE_MAP = [
  ['users', 'users'],
  ['categories', 'categories'],
  ['stores', 'stores'],
  ['products', 'products'],
  ['barcodeCatalog', 'barcode_catalog'],
  ['orders', 'orders'],
  ['craftQuotes', 'craft_quotes'],
  ['favoriteStores', 'favorite_stores'],
  ['transactions', 'wallet_transactions'],
  ['chatMessages', 'chat_messages'],
  ['auditLogs', 'audit_logs'],
  ['governorates', 'governorates'],
  ['storeMembers', 'store_members'],
  ['stockMovements', 'stock_movements'],
  ['businessContacts', 'business_contacts'],
  ['businessInvoices', 'business_invoices'],
  ['stocktakeSessions', 'stocktake_sessions'],
  ['storeAccounts', 'store_accounts'],
  ['storeAccountEntries', 'store_account_entries'],
  ['businessExpenses', 'business_expenses'],
  ['businessOffers', 'business_offers'],
  ['wholesaleListings', 'wholesale_listings'],
  ['wholesaleOrders', 'wholesale_orders'],
  ['wholesaleMessages', 'wholesale_messages'],
  ['businessAuditLogs', 'business_audit_logs'],
  ['platformDocuments', 'platform_documents'],
  ['directTransportRequests', 'direct_transport_requests'],
  ['transportBids', 'transport_bids'],
  ['harajListings', 'haraj_listings'],
  ['harajMessages', 'haraj_messages'],
  ['harajReports', 'haraj_reports'],
  ['realEstateAds', 'real_estate_ads'],
  ['driverWallets', 'driver_wallets'],
  ['customerTrustScores', 'customer_trust_scores'],
  ['sovereignTrainingEntries', 'sovereign_training_entries'],
];

const dataStatements = [];
const rowCounts = {};
const nowIso = new Date().toISOString();

for (const [jsonKey, tableName] of COLLECTION_TABLE_MAP) {
  const rows = Array.isArray(data[jsonKey]) ? data[jsonKey] : [];
  const allowedCols = tableColumns.get(tableName);
  if (!allowedCols || rows.length === 0) continue;

  let inserted = 0;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const cols = [];
    const vals = [];
    for (const [k, v] of Object.entries(row)) {
      const colName = camelToSnake(k);
      if (!allowedCols.has(colName)) continue;
      cols.push(`"${colName}"`);
      vals.push(sqlLiteral(v));
    }
    if (cols.length === 0) continue;
    const insertSql = `INSERT OR IGNORE INTO "${tableName}" (${cols.join(', ')}) VALUES (${vals.join(', ')});`;
    sqlite.exec(insertSql);
    dataStatements.push(insertSql);
    inserted += 1;
  }
  if (inserted > 0) rowCounts[tableName] = inserted;
}

// Store singleton settings objects in platform_settings
const settingsEntries = [
  ['platform_config', data.config],
  ['notification_preferences', data.notificationPreferences],
].filter(([, val]) => val && typeof val === 'object');

for (const [key, val] of settingsEntries) {
  const insertSql = `INSERT OR IGNORE INTO "platform_settings" ("key", "value", "updated_at") VALUES (${sqlLiteral(key)}, ${sqlLiteral(val)}, ${sqlLiteral(nowIso)});`;
  sqlite.exec(insertSql);
  dataStatements.push(insertSql);
}
if (settingsEntries.length > 0) {
  rowCounts.platform_settings = settingsEntries.length;
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, '0001_schema.sql'), schemaSql, { encoding: 'utf8', mode: 0o600 });
fs.writeFileSync(
  path.join(outDir, '0002_data.sql'),
  `-- Generated from local data/platform-db.json (contains user records; do NOT commit)\n${dataStatements.join('\n')}\n`,
  { encoding: 'utf8', mode: 0o600 }
);

const totalRows = Object.values(rowCounts).reduce((a, b) => a + b, 0);
console.log(
  JSON.stringify(
    {
      ok: true,
      tablesCreated: tableColumns.size,
      totalRowsExported: totalRows,
      rowCounts,
      files: ['data/d1-export/0001_schema.sql', 'data/d1-export/0002_data.sql'],
    },
    null,
    2
  )
);
