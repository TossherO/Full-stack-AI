import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { inspect, isDeepStrictEqual } from 'node:util';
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
  console.error(
    '运行 npm run learn -- 01 检查第 1 周。换成 all 检查全部，末尾加 --solution 则检查参考答案。',
  );
  process.exit(2);
}
const mode = reference ? 'solutions' : 'work';
console.log(reference ? '正在检查 solutions/ 里的参考答案。' : '正在检查你在 work/ 里写的函数。');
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
      const actual = await fn(...copy);
      if (!isDeepStrictEqual(actual, expected)) {
        throw new Error(`实际返回 ${inspect(actual, { depth: 4, maxArrayLength: 20 })}`);
      }
      assert.deepStrictEqual(copy, args, '请不要修改输入数据');
      passed++;
    } catch (e) {
      failures++;
      if (failures === 1) {
        console.error(`第 ${Number(id)} 周，先检查这道题“${label}”。`);
        console.error(`调用 ${name}(${args.map((x) => JSON.stringify(x)).join(', ')})`);
        console.error(`预期返回 ${JSON.stringify(expected)}`);
        console.error(e instanceof Error ? e.message : e);
      }
    }
  }
  if (!failures) console.log('W' + id + '  ' + name + '  ✓ ' + cases.length);
  else
    console.error(
      `打开 ${mode}/${id}.ts 检查 ${name}。题目在 course/units/${id}.md，用例在 tests/examples.json 的 "${id}" 下。`,
    );
}
console.log('通过 ' + passed + ' / ' + total + '。');
if (!reference && passed === total)
  console.log('函数练习已通过。回到讲义，试试在工作台或实验中验证同一条规则。');
if (!reference && passed < total && week !== 'all')
  console.error('保存修改后，重新运行 npm run learn -- ' + week + '。');
process.exitCode = passed === total ? 0 : 1;
