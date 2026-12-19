import type { DB } from './database.ts';
import { sampleQuestions } from '../../packages/contracts/index.ts';
import { library } from '../../packages/engine/corpus.ts';
import { answer } from '../../packages/engine/answer.ts';
import { randomUUID } from 'node:crypto';

// An explicit, deterministic example for the two local teaching profiles.
export async function seedExamples(db: DB) {
  for (const owner of ['alice', 'bob']) {
    const docs = library.slice(0, 3).map((d) => ({ ...d, id: (owner === 'bob' ? 'b-' : '') + d.id }));
    const input = {
      question: sampleQuestions[0],
      sources: docs.map(({ id, version }) => ({ id, version })),
      mode: 'extract',
      strategy: 'lexical',
    } as const;
    const result = await answer(input, docs);
    await db.tx((q) =>
      q(
        `INSERT INTO rd_jobs(id,owner,request_key,payload,status,revision,created,result)
      VALUES(?,?,?,?,'done',1,?,?) ON CONFLICT DO NOTHING`,
        randomUUID(),
        owner,
        'tutorial-example',
        JSON.stringify(input),
        Date.now(),
        JSON.stringify(result),
      ),
    );
  }
}
