// Small file-backed collections for the mock backend (data/*.json). Server only.
// Loaded once per process, written atomically (tmp file + rename) shortly after each change.
// This is the stand-in for real tables: README → "Games: data model" lists the entities and indexes
// to create in Postgres when the NestJS backend takes over.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const DATA_DIR = process.env.DATA_DIR || join(process.cwd(), 'data');

type Store<T> = { data: T; timer?: ReturnType<typeof setTimeout>; file: string };
const g = globalThis as unknown as { __gpCholoJson?: Map<string, Store<unknown>> };
const stores: Map<string, Store<unknown>> = (g.__gpCholoJson ??= new Map());

/** A JSON document kept in memory and saved to data/<name>.json. Mutate `.data` then call `save()`. */
export function jsonDoc<T>(name: string, initial: () => T) {
  let s = stores.get(name) as Store<T> | undefined;
  if (!s) {
    const file = join(DATA_DIR, `${name}.json`);
    let data: T;
    try {
      data = JSON.parse(readFileSync(file, 'utf8')) as T;
    } catch {
      data = initial();
    }
    s = { data, file };
    stores.set(name, s as Store<unknown>);
  }
  const store = s;
  return {
    get data() { return store.data; },
    set data(v: T) { store.data = v; },
    /** Saves within ~200 ms; several changes in a burst become one write. */
    save() {
      if (store.timer) return;
      store.timer = setTimeout(() => {
        store.timer = undefined;
        flush(store);
      }, 200);
    },
    /** Saves now (use before responding when losing the change would matter). */
    flush() {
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
