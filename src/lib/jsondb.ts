// Domain collections use the current MySQL transaction or local JSON in standalone development.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { databaseScope, mysqlEnabled } from './mysql';

export const DATA_DIR = process.env.DATA_DIR || join(process.cwd(), 'data');

type Store<T> = { data: T; timer?: ReturnType<typeof setTimeout>; file: string };
const g = globalThis as unknown as { __gpCholoJson?: Map<string, Store<unknown>> };
const stores: Map<string, Store<unknown>> = (g.__gpCholoJson ??= new Map());

/** A JSON document kept in memory and saved to data/<name>.json. Mutate `.data` then call `save()`. */
export function jsonDoc<T>(name: string, initial: () => T) {
  const file = join(DATA_DIR, `${name}.json`);
  function localStore() {
    let store = stores.get(name) as Store<T> | undefined;
    if (!store) {
      let data: T;
      try {
        data = JSON.parse(readFileSync(file, 'utf8')) as T;
      } catch {
        data = initial();
      }
      store = { data, file };
      stores.set(name, store as Store<unknown>);
    }
    return store;
  }
  function activeScope() {
    const scope = databaseScope();
    if (!scope && mysqlEnabled()) throw new Error(`Missing MySQL scope for ${name}.`);
    return scope;
  }
  function saveMysql() {
    const scope = activeScope();
    if (!scope) return false;
    if (!scope.writable) throw new Error(`Cannot write ${name} in a read-only operation.`);
    scope.dirty.add(name);
    return true;
  }
  return {
    get data(): T {
      const scope = activeScope();
      if (!scope) return localStore().data;
      if (!scope.rows.has(name)) scope.rows.set(name, initial());
      return scope.rows.get(name) as T;
    },
    set data(v: T) {
      const scope = activeScope();
      if (scope) scope.rows.set(name, v);
      else localStore().data = v;
    },
    /** Saves within ~200 ms; several changes in a burst become one write. */
    save() {
      if (saveMysql()) return;
      const store = localStore();
      if (store.timer) return;
      store.timer = setTimeout(() => {
        store.timer = undefined;
        flush(store);
      }, 200);
    },
    /** Saves now (use before responding when losing the change would matter). */
    flush() {
      if (saveMysql()) return;
      const store = localStore();
      if (store.timer) clearTimeout(store.timer);
      store.timer = undefined;
      flush(store);
    },
  };
}

function flush<T>(s: Store<T>) {
  try {
    mkdirSync(dirname(s.file), { recursive: true });
    writeFileSync(`${s.file}.tmp`, JSON.stringify(s.data));
    renameSync(`${s.file}.tmp`, s.file);
  } catch (e) {
    console.error(`[jsondb] could not save ${s.file}:`, (e as Error).message);
  }
}
