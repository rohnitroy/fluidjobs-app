/**
 * Builds the LOCAL development database from scratch.
 *
 *   cd backend && node scripts/setup-local-db.js --reset
 *
 * Runs, in order:
 *   1. database/local-dev/00_*.sql   core tables the migrations assume already exist
 *   2. database/migrations/*.sql     the project's migrations
 *   3. database/local-dev/9*.sql     tables and columns only the code defines
 *
 * Some old migrations conflict with later ones (for example they reference roles that
 * only exist in production). Those statements are skipped and counted; the files in
 * database/local-dev make up the difference. --reset drops the database first.
 *
 * Afterwards: start the backend once (it adds a few columns on startup), then run
 * create-test-users.js and seed-demo-data.js.
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Client } = require('pg');

const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST);
if (process.env.NODE_ENV !== 'development' || !isLocalHost) {
  console.error('Refusing to run: needs NODE_ENV=development and a localhost DB_HOST.');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..', '..', 'database');
const DB_NAME = process.env.DB_NAME;
const connection = (database) => ({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database,
});

/** Splits SQL into statements, respecting quotes, comments and $tag$ blocks. */
function splitStatements(sql) {
  const statements = [];
  let current = '';
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === '-' && next === '-') {
      const end = sql.indexOf('\n', i);
      i = end === -1 ? sql.length : end + 1;
      current += '\n';
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? sql.length : end + 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === ch && sql[j + 1] === ch) { j += 2; continue; }
        if (sql[j] === ch) break;
        j++;
      }
      current += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (ch === '$') {
      const tag = sql.slice(i).match(/^\$[A-Za-z0-9_]*\$/);
      if (tag) {
        const end = sql.indexOf(tag[0], i + tag[0].length);
        const stop = end === -1 ? sql.length : end + tag[0].length;
        current += sql.slice(i, stop);
        i = stop;
        continue;
      }
    }
    if (ch === ';') {
      if (current.trim()) statements.push(current.trim());
      current = '';
      i++;
      continue;
    }
    current += ch;
    i++;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

const naturalSort = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const sqlFiles = (dir, filter) =>
  fs.readdirSync(dir).filter((f) => f.endsWith('.sql') && filter(f)).sort(naturalSort).map((f) => path.join(dir, f));

async function main() {
  const admin = new Client(connection('postgres'));
  await admin.connect();
  if (process.argv.includes('--reset')) {
    await admin.query(`DROP DATABASE IF EXISTS "${DB_NAME}" WITH (FORCE)`);
    console.log(`Dropped database ${DB_NAME}`);
  }
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB_NAME]);
  if (exists.rowCount === 0) {
    await admin.query(`CREATE DATABASE "${DB_NAME}"`);
    console.log(`Created database ${DB_NAME}`);
  }
  await admin.end();

  const db = new Client(connection(DB_NAME));
  await db.connect();
  const files = [
    ...sqlFiles(path.join(ROOT, 'local-dev'), (f) => f.startsWith('0')),
    ...sqlFiles(path.join(ROOT, 'migrations'), () => true),
    ...sqlFiles(path.join(ROOT, 'local-dev'), (f) => !f.startsWith('0')),
  ];

  let ran = 0;
  let skipped = 0;
  for (const file of files) {
    for (const statement of splitStatements(fs.readFileSync(file, 'utf8'))) {
      try {
        await db.query(statement);
        ran++;
      } catch (error) {
        skipped++;
        if (process.argv.includes('--verbose')) {
          console.log(`  skipped in ${path.basename(file)}: ${error.message}`);
        }
      }
    }
  }
  const tables = await db.query(
    "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'"
  );
  await db.end();
  console.log(`Ran ${ran} statements from ${files.length} files, skipped ${skipped} (use --verbose to list them).`);
  console.log(`Database ${DB_NAME} has ${tables.rows[0].n} tables.`);
}

main().catch((error) => {
  console.error('Setup failed:', error.message);
  process.exit(1);
});
