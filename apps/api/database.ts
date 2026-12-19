import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { SQLInputValue } from 'node:sqlite';
import { library } from '../../packages/engine/corpus.ts';
type Value = string | number | null;
export type Row = Record<string, any>;
export type Query = (sql: string, ...args: Value[]) => Promise<Row[]>;
export type DB = {
  kind: 'sqlite' | 'postgres';
  tx: <T>(fn: (query: Query) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

// One serialized connection per process. Locks cover data changes, never inference.
export async function connect(filename = ':memory:', url?: string): Promise<DB> {
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  let query: Query, close: DB['close'];
  if (url) {
    const { Client } = await import('pg');
    const client = new Client({ connectionString: url });
    await client.connect();
    await client.query(schema);
    query = async (sql, ...args) => {
      let i = 0;
      const pgSQL = sql.replaceAll('?', () => '$' + ++i);
      return (await client.query(pgSQL, args)).rows;
    };
    close = () => client.end();
  } else {
    if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
    const { DatabaseSync } = await import('node:sqlite');
    const conn = new DatabaseSync(filename);
    conn.exec('PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    conn.exec(schema);
    query = async (sql, ...args) => conn.prepare(sql).all(...(args as SQLInputValue[]));
    close = async () => conn.close();
  }
  let tail: Promise<unknown> = Promise.resolve();
  function tx<T>(fn: (q: Query) => Promise<T>): Promise<T> {
    const promise = tail.then(async () => {
      await query(url ? 'BEGIN' : 'BEGIN IMMEDIATE');
      try {
        const value = await fn(query);
        await query('COMMIT');
        return value;
      } catch (error) {
        await query('ROLLBACK');
        throw error;
      }
    });
    tail = promise.catch(() => {});
    return promise;
  }
  await tx(async (q) => {
    for (const owner of ['alice', 'bob']) {
      for (const [index, d] of library.entries()) {
        await q(
          'INSERT INTO rd_docs (owner,id,title,tag,version,body,created) VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',
          owner,
          (owner === 'bob' ? 'b-' : '') + d.id,
          d.title,
          d.tag,
          d.version,
          d.text,
          100 - index,
        );
      }
    }
  });
  return {
    kind: url ? 'postgres' : 'sqlite',
    tx,
    close: async () => {
      await tail;
      await close();
    },
  };
}
export const openLocal = () =>
  connect(process.env.RD_FILE || '.local/researchdesk.sqlite', process.env.RD_DATABASE_URL);
