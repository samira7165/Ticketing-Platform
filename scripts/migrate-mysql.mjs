import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import nextEnv from '@next/env';
import { createConnection } from 'mysql2/promise';

nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== 'production');

const url = process.env.MYSQL_URL;
if (!url) throw new Error('Set MYSQL_URL to an existing MySQL database before migrating.');

const dataDir = process.env.DATA_DIR || join(process.cwd(), 'data');
const contentFile = process.env.CONTENT_FILE ? resolve(process.env.CONTENT_FILE) : join(process.cwd(), 'data', 'content.json');
const names = ['store', 'content', 'players', 'contest', 'music-library', 'guess-config', 'guess-sessions', 'admin-access', 'fan-media', 'moments'];
const documents = [];
for (const name of names) {
  const file = name === 'content' ? contentFile : join(dataDir, `${name}.json`);
  try {
    const value = JSON.parse(await readFile(file, 'utf8'));
    const payload = JSON.stringify(name === 'admin-access' ? { ...value, sessions: [] } : value);
    documents.push({ name, payload });
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Could not read the ${name} JSON collection.`, { cause: error });
  }
}

const database = await createConnection(url);
try {
  await database.query(`CREATE TABLE IF NOT EXISTS gpc_write_lock (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY
  ) ENGINE=InnoDB`);
  await database.query(`CREATE TABLE IF NOT EXISTS gpc_documents (
    name VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    payload JSON NOT NULL
  ) ENGINE=InnoDB`);
  await database.query('INSERT IGNORE INTO gpc_write_lock (id) VALUES (1)');

  await database.beginTransaction();
  try {
    await database.query('SELECT id FROM gpc_write_lock WHERE id = 1 FOR UPDATE');
    const [rows] = await database.query('SELECT name FROM gpc_documents');
    const known = new Set(rows.map((row) => row.name));
    const imported = [];
    for (const { name, payload } of documents) {
      if (known.has(name)) continue;
      await database.execute('INSERT INTO gpc_documents (name, payload) VALUES (?, ?)', [name, payload]);
      imported.push(name);
    }
    await database.commit();
    console.log(imported.length ? `Imported: ${imported.join(', ')}.` : 'MySQL schema ready. No new JSON collections to import.');
  } catch (error) {
    await database.rollback();
    throw error;
  }
} finally {
  await database.end();
}
