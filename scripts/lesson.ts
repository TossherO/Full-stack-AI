import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const [week, flag] = process.argv.slice(2);
const reference = flag === '--solution';
type Group = { name: string; cases: [string, unknown[], unknown][] };
const groups: Record<string, Group> = JSON.parse(readFileSync('tests/examples.json', 'utf8'));
if (
  !week ||
  (!Object.hasOwn(groups, week) && week !== 'all') ||
  (flag && !reference) ||
  process.argv.length > 4
) {
  console.error('用法：npm run learn -- 01 [--solution]，或使用 all 检查全部。');
  process.exit(2);
}
const mode = reference ? 'solutions' : 'work';
console.log(reference ? '参考实现 · 不代表个人完成' : '学员实现 · 只检查 work 目录的函数');
let total = 0,
  passed = 0;
for (const id of week === 'all' ? Object.keys(groups).sort() : [week]) {
  const { name, cases } = groups[id];
  const fn = (await import('../' + mode + '/' + id + '.ts'))[name];
  let failures = 0;
  for (const [label, args, expected] of cases) {
    const copy = structuredClone(args);
    total++;
    try {
      assert.deepStrictEqual(await fn(...copy), expected);
      assert.deepStrictEqual(copy, args, '请不要修改输入数据');
      passed++;
    } catch (e) {
      if (!failures++)
        console.error('W' + id + ' · ' + label + ' · ' + (e instanceof Error ? e.message : e));
    }
  }
  if (!failures) console.log('W' + id + '  ' + name + '  ✓ ' + cases.length);
  else console.error('定位：' + mode + '/' + id + '.ts，讲义 course/units/' + id + '.md');
}
console.log('通过 ' + passed + ' / ' + total + '。产品实践与独立变式需另行验收。');
process.exitCode = passed === total ? 0 : 1;
