import { checkpoints } from '../course/checkpoints.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { cases, docs } from '../evals/cases.ts';
import { evaluate } from '../evals/run.ts';
import { answer } from '../packages/engine/answer.ts';
import { order } from '../solutions/14.ts';
import { covers } from '../solutions/01.ts';

test('每周均有授课页、练习入口、参考函数和公开用例', async () => {
  const weeks = JSON.parse(readFileSync('tests/examples.json', 'utf8'));
  const toc = readFileSync('course/README.md', 'utf8');
  assert.equal(Object.keys(weeks).length, 32);
  for (let n = 1; n <= 32; n++) {
    const id = String(n).padStart(2, '0');
    const { name, cases } = weeks[id];
    assert.ok(cases.length >= 3, id);
    const lesson = readFileSync('course/units/' + id + '.md', 'utf8');
    assert.ok(toc.includes('units/' + id + '.md') && lesson.startsWith('# W' + id + ' · '));
    assert.ok(lesson.includes('work/' + id + '.ts') && lesson.includes('npm run learn -- ' + id));
    const [question, right, wrong, why] = checkpoints[n - 1];
    assert.ok(question && right !== wrong && why);
    assert.match(lesson, /\]\(https:\/\//);
    assert.ok(readFileSync('work/' + id + '.ts', 'utf8').includes(name));
    assert.equal(typeof (await import('../solutions/' + id + '.ts'))[name], 'function');
  }
});
test('逐题核对工作台离线模式与独立评测的引用', async () => {
  const rows = evaluate(covers, order);
  for (const c of cases) {
    const selected = c.ids.map((id) => docs.find((d) => d.id === id)!);
    const result = await answer(
      {
        question: c.q,
        mode: 'extract',
        strategy: 'lexical',
        sources: selected.map(({ id, version }) => ({ id, version })),
      },
      selected,
    );
    assert.deepEqual(
      [...new Set(result.claims.flatMap((cl) => cl.refs))],
      rows.find((r) => r.id === c.id)!.refs,
      c.id,
    );
  }
});

test('仓库入口、讲义、实验与验证记录的本地链接有效', () => {
  const files = ['README.md', 'VERIFICATION.md', ...globSync('course/**/*.md'), ...globSync('labs/**/*.md')];
  for (const file of files) {
    for (const match of readFileSync(file, 'utf8').matchAll(/\]\(([^)]+)\)/g)) {
      const path = match[1].split('#')[0];
      if (!path || path.startsWith('https://') || path.startsWith('http://')) continue;
      assert.ok(existsSync(resolve(dirname(file), path)), file + ' → ' + path);
    }
  }
});
