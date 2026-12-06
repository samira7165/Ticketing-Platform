import { AsyncLocalStorage } from 'node:async_hooks';
import { createPool, type Pool, type RowDataPacket } from 'mysql2/promise';

type Scope = {
  rows: Map<string, unknown>;
  dirty: Set<string>;
  values: Map<string, unknown>;
  beforeCommit: (() => void)[];
  afterCommit: (() => void)[];
  afterRollback: (() => void)[];
  writable: boolean;
};

const globals = globalThis as typeof globalThis & {
  gpMysqlScope?: AsyncLocalStorage<Scope>;
  gpMysqlPool?: Pool;
};
const storage = globals.gpMysqlScope ??= new AsyncLocalStorage<Scope>();
export const mysqlEnabled = () => Boolean(process.env.MYSQL_URL);
export const databaseScope = () => storage.getStore();

interface DocumentRow extends RowDataPacket { name: string; payload: string }

/** Each operation sees a consistent snapshot. Writers lock a single InnoDB row before reading. */
export async function withDatabase<T>(run: () => T | Promise<T>, writable = false): Promise<T> {
  if (!mysqlEnabled() || databaseScope()) return run();
  const pool = globals.gpMysqlPool ??= createPool(process.env.MYSQL_URL!);
  const connection = await pool.getConnection();
  const scope: Scope = {
    rows: new Map(), dirty: new Set(), values: new Map(), writable,
    beforeCommit: [], afterCommit: [], afterRollback: [],
  };
  try {
    await connection.beginTransaction();
    if (writable) {
      const [locks] = await connection.query<RowDataPacket[]>('SELECT id FROM gpc_write_lock WHERE id = 1 FOR UPDATE');
      if (!locks.length) throw new Error('MySQL schema is missing its write lock. Run npm run db:migrate.');
    }
    const [rows] = await connection.query<DocumentRow[]>('SELECT name, CAST(payload AS CHAR CHARACTER SET utf8mb4) AS payload FROM gpc_documents');
    for (const row of rows) scope.rows.set(row.name, JSON.parse(row.payload));
    const result = await storage.run(scope, async () => {
      const value = await run();
      if (value instanceof Response && value.status >= 500) return value;
      for (const finish of scope.beforeCommit) finish();
      for (const name of scope.dirty) {
        const payload = JSON.stringify(scope.rows.get(name));
        await connection.execute(
          'INSERT INTO gpc_documents (name, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = ?',
          [name, payload, payload],
        );
      }
      return value;
    });
    if (result instanceof Response && result.status >= 500) {
      await connection.rollback();
      runCallbacks(scope.afterRollback);
      return result;
    }
    await connection.commit();
    runCallbacks(scope.afterCommit);
    return result;
  } catch (error) {
    await connection.rollback().catch(() => {});
    runCallbacks(scope.afterRollback);
    throw error;
  } finally {
    connection.release();
  }
}

function runCallbacks(callbacks: (() => void)[]) {
  for (const callback of callbacks) {
    try { callback(); } catch (error) { console.error('Database completion callback failed:', error); }
  }
}

export function databaseRoute<Args extends unknown[]>(handler: (...args: Args) => Response | Promise<Response>, writable: boolean) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await withDatabase(() => handler(...args), writable);
    } catch (error) {
      if (!mysqlEnabled()) throw error;
      console.error('MySQL request failed:', error instanceof Error ? error.message : 'Unknown error');
      return Response.json({ ok: false, error: 'Database temporarily unavailable. Try again.' }, { status: 503 });
    }
  };
}
