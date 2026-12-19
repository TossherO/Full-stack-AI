import { randomUUID } from 'node:crypto';
import type { DB, Query, Row } from './database.ts';
import type { Doc, Question, Selection, Task, Note } from '../../packages/contracts/index.ts';
export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const absent = () => new Problem(404, '没有找到可访问的记录');
const conflict = () => new Problem(409, '版本或任务状态已变化，请重新核对');
function document(r: Row): Doc {
  return { id: r.id, title: r.title, text: r.body, version: r.version, tag: r.tag };
}
function task(r: Row): Task {
  return {
    id: r.id,
    status: r.status,
    input: JSON.parse(r.payload),
    revision: r.revision,
    created: Number(r.created),
    result: r.result ? JSON.parse(r.result) : null,
    error: r.error,
    usage: r.usage,
  };
}
export async function sources(q: Query, owner: string, refs: Selection[], latest = false) {
  const documents: Doc[] = [];
  for (const ref of refs) {
    const [row] = await q(
      'SELECT * FROM rd_docs WHERE owner=? AND id=? ' +
        (latest ? 'ORDER BY version DESC LIMIT 1' : 'AND version=?'),
      owner,
      ref.id,
      ...(latest ? [] : [ref.version]),
    );
    if (!row) throw absent();
    if (row.version !== ref.version) throw conflict();
    documents.push(document(row));
  }
  return documents;
}
async function readTask(q: Query, owner: string, id: string): Promise<Task> {
  const [row] = await q('SELECT * FROM rd_jobs WHERE owner=? AND id=?', owner, id);
  if (!row) throw absent();
  return task(row);
}
export function store(db: DB) {
  // In this teaching app serialize version creation and approval per owner.
  // Re-read the latest version after acquiring the lock, before any side effect.
  async function lockEdits(q: Query, owner: string) {
    if (db.kind === 'postgres') await q('SELECT pg_advisory_xact_lock(4287, hashtext(?))', owner);
  }
  return {
    docs: (owner: string) =>
      db.tx(async (q) =>
        (
          await q(
            `SELECT * FROM rd_docs d WHERE owner=? AND NOT EXISTS
      (SELECT 1 FROM rd_docs n WHERE n.owner=d.owner AND n.id=d.id AND n.version>d.version) ORDER BY created DESC,id`,
            owner,
          )
        ).map(document),
      ),
    snapshot: (owner: string, ref: Selection) => db.tx(async (q) => (await sources(q, owner, [ref]))[0]),
    saveDoc: (owner: string, input: { title: string; text: string; id?: string; version?: number }) =>
      db.tx(async (q) => {
        await lockEdits(q, owner);
        const id = input.id ?? randomUUID();
        if (input.id) {
          const [d] = await sources(q, owner, [{ id, version: input.version! }], true);
          if (d.text === input.text && d.title === input.title) return d;
        } else {
          const [same] = await q(
            `SELECT * FROM rd_docs d WHERE owner=? AND title=? AND body=? AND NOT EXISTS
         (SELECT 1 FROM rd_docs n WHERE n.owner=d.owner AND n.id=d.id AND n.version>d.version) LIMIT 1`,
            owner,
            input.title,
            input.text,
          );
          if (same) return document(same);
        }
        const [r] = await q(
          'INSERT INTO rd_docs(owner,id,title,tag,version,body,created) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING *',
          owner,
          id,
          input.title,
          '个人资料',
          (input.version ?? 0) + 1,
          input.text,
          Date.now(),
        );
        if (!r) throw conflict();
        return document(r);
      }),
    submit: (owner: string, key: string, input: Question) =>
      db.tx(async (q) => {
        await lockEdits(q, owner);
        const payload = JSON.stringify(input);
        const existing = async () => {
          const [prior] = await q('SELECT * FROM rd_jobs WHERE owner=? AND request_key=?', owner, key);
          if (prior && prior.payload !== payload) throw conflict();
          return prior ? task(prior) : undefined;
        };
        const old = await existing();
        if (old) return old;
        const docs = await sources(q, owner, input.sources, true);
        if (docs.reduce((n, d) => n + d.text.length, 0) > 24000)
          throw new Problem(422, '总资料长度请控制在 24000 以内');
        const [row] = await q(
          "INSERT INTO rd_jobs(id,owner,request_key,payload,status,revision,created) VALUES(?,?,?,?,'queued',1,?) ON CONFLICT DO NOTHING RETURNING *",
          randomUUID(),
          owner,
          key,
          payload,
          Date.now(),
        );
        if (row) return task(row);
        return (await existing())!;
      }),
    get: (owner: string, id: string) => db.tx((q) => readTask(q, owner, id)),
    recent: (owner: string) =>
      db.tx(async (q) =>
        (await q('SELECT * FROM rd_jobs WHERE owner=? ORDER BY created DESC LIMIT 10', owner)).map(task),
      ),
    cancel: (owner: string, id: string) =>
      db.tx(async (q) => {
        await q(
          `UPDATE rd_jobs SET status=CASE WHEN status='queued' THEN 'cancelled' ELSE 'cancel_requested' END,
       revision=revision+1 WHERE owner=? AND id=? AND status IN ('queued','running')`,
          owner,
          id,
        );
        return readTask(q, owner, id);
      }),
    approve: (owner: string, id: string, text: string, version: number) =>
      db.tx(async (q) => {
        await lockEdits(q, owner);
        const job = await readTask(q, owner, id);
        if (job.status !== 'done' || !job.result?.claims.length) throw conflict();
        const [same] = await q('SELECT * FROM rd_notes WHERE owner=? AND job=?', owner, id);
        if (same && same.body === text && same.version === version + 1) return { version: same.version };
        await sources(q, owner, job.input.sources, true);
        const [written] =
          version === 0
            ? await q(
                'INSERT INTO rd_notes(owner,job,body,version,created) VALUES(?,?,?,1,?) ON CONFLICT DO NOTHING RETURNING version',
                owner,
                id,
                text,
                Date.now(),
              )
            : await q(
                'UPDATE rd_notes SET body=?,version=version+1 WHERE owner=? AND job=? AND version=? RETURNING version',
                text,
                owner,
                id,
                version,
              );
        if (!written) throw conflict();
        return { version: written.version };
      }),
    notes: (owner: string) =>
      db.tx(async (q) => {
        const rows = await q(
          'SELECT n.*,j.payload FROM rd_notes n JOIN rd_jobs j ON j.owner=n.owner AND j.id=n.job WHERE n.owner=? ORDER BY n.created DESC',
          owner,
        );
        const versions = await q('SELECT id,MAX(version) AS v FROM rd_docs WHERE owner=? GROUP BY id', owner);
        return rows.map((r): Note => {
          const input: Question = JSON.parse(r.payload);
          return {
            id: r.job,
            question: input.question,
            text: r.body,
            created: Number(r.created),
            version: r.version,
            outdated: input.sources.some((s) => !versions.some((d) => d.id === s.id && d.v === s.version)),
          };
        });
      }),
    feedback: (owner: string, id: string, reason: string) =>
      db.tx(async (q) => {
        if ((await readTask(q, owner, id)).status !== 'done') throw conflict();
        await q(
          'INSERT INTO rd_feedback(owner,job,reason,created) VALUES(?,?,?,?) ON CONFLICT(owner,job) DO UPDATE SET reason=excluded.reason,created=excluded.created',
          owner,
          id,
          reason,
          Date.now(),
        );
      }),
  };
}
