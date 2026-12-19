/// <reference types="vite/client" />
import { useEffect, useState } from 'react';
import { library } from '../../../packages/engine/corpus.ts';
import { chunks } from '../../../packages/engine/retrieve.ts';
import { checkpoints } from '../../../course/checkpoints.ts';
import { I } from './icons.tsx';

const lessons = Object.entries(
  import.meta.glob('../../../course/units/*.md', { query: '?raw', import: 'default', eager: true }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, text]) => String(text).trim());
function inline(text: string) {
  return text.split(/(\[[^\]]+\]\(https?:\/\/[^)]+\)|`[^`]+`)/).map((v, i) => {
    const m = v.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (m)
      return (
        <a key={i} href={m[2]} rel="noreferrer" target="_blank">
          {m[1]}
        </a>
      );
    return v.startsWith('`') ? <code key={i}>{v.slice(1, -1)}</code> : v;
  });
}
function WrongCitation() {
  const [source, setSource] = useState(1);
  const [checked, setChecked] = useState(false);
  const doc = library[source];
  const passage = chunks(doc)[1];
  return (
    <section className="panel item experiment">
      <h3>这段原文能证明下面的说法吗？</h3>
      <p>“按旧方案，标准版新用户可以免费试用 14 天。”</p>
      <div className="paper">
        <strong>{doc.title}</strong>
        <mark>{passage.quote}</mark>
      </div>
      <div className="row">
        <button
          className="outline"
          onClick={() => {
            setSource(1 - source);
            setChecked(false);
          }}
        >
          切换出处
        </button>
        <button className="primary" onClick={() => setChecked(true)}>
          核对结论
        </button>
      </div>
      <div role="status">
        {checked &&
          (source === 0
            ? '支持。旧版原文明确给出 14 天。要查什么时候改成了 7 天，还得读切换通知。'
            : '不支持。这份修订版只说试用期改成了 7 天。点“切换出处”，看看旧方案怎么说。')}
      </div>
    </section>
  );
}
function Challenge({ index }: { index: number }) {
  const [guess, setGuess] = useState<string>();
  const [question, right, wrong, why] = checkpoints[index];
  const choices = (index * 17 + 5) % 13 < 6 ? [wrong, right] : [right, wrong];
  return (
    <section className="challenge panel item">
      <h2>读完试一题</h2>
      <p>{question}</p>
      <div className="row">
        {choices.map((c) => (
          <button className="outline" key={c} aria-pressed={guess === c} onClick={() => setGuess(c)}>
            {c}
          </button>
        ))}
      </div>
      <div role="status">
        {guess && (
          <p className={guess === right ? 'ok' : 'warning'}>
            {guess === right ? '答对了。' : '再试一次。'}
            {why}
          </p>
        )}
      </div>
    </section>
  );
}
const tasks = ['我的函数通过了测试', '我做过本周实验', '我能独立解释结果'];
const fullWeek = (1 << tasks.length) - 1;
function readProgress(key: string) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { marks: lessons.map(() => 0), persistent: true };
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.length === lessons.length &&
      parsed.every((x) => Number.isInteger(x) && x >= 0 && x <= fullWeek)
    ) {
      return { marks: parsed as number[], persistent: true };
    }
  } catch {}
  return { marks: lessons.map(() => 0), persistent: false };
}

export function Course({ user }: { user: string }) {
  const key = 'rd.lesson.' + user;
  const progressKey = 'rd.progress.v1.' + user;
  const [progress, setProgress] = useState(() => readProgress(progressKey));
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === progressKey || e.key === null) setProgress(readProgress(progressKey));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [progressKey]);
  const [index, setIndex] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(key) ?? sessionStorage.getItem(key));
      if (Number.isInteger(saved) && lessons[saved]) return saved;
    } catch {}
    return 0;
  });
  const move = (n: number) => {
    setIndex(n);
    try {
      localStorage.setItem(key, String(n));
    } catch {}
    window.scrollTo(0, 0);
  };
  const lesson = lessons[index] ?? '';
  const done = progress.marks.filter((mark) => mark === fullWeek).length;
  const next = progress.marks.findIndex((mark, i) => i > index && mark !== fullWeek);
  const resume = next < 0 ? progress.marks.findIndex((mark) => mark !== fullWeek) : next;
  function markTask(bit: number, checked: boolean) {
    const saved = readProgress(progressKey);
    const marks = [...(progress.persistent && saved.persistent ? saved.marks : progress.marks)];
    marks[index] = checked ? marks[index] | bit : marks[index] & ~bit;
    try {
      localStorage.setItem(progressKey, JSON.stringify(marks));
      setProgress({ marks, persistent: true });
    } catch {
      setProgress({ marks, persistent: false });
    }
  }
  return (
    <section className="lesson">
      <h1>学习路径</h1>
      <p className="subtitle">
        先跟着讲义做实验，再到终端检查自己的代码。每周可预留 6–8 小时，按自己的进度来。
      </p>
      <label>
        选择课程
        <select value={index} onChange={(e) => move(Number(e.target.value))}>
          {lessons.map((t, i) => (
            <option value={i} key={i}>
              {progress.marks[i] === fullWeek ? '✓ ' : ''}
              {t.split('\n')[0].slice(2)}
            </option>
          ))}
        </select>
      </label>
      <section className="panel item progress" aria-label="学习进度">
        <div className="row between">
          <strong>
            已完成 {done} / {lessons.length} 周
          </strong>
          {progress.marks[index] === fullWeek && resume >= 0 && resume !== index && (
            <button className="quiet" onClick={() => move(resume)}>
              继续学第 {resume + 1} 周 <I n="right" size={15} />
            </button>
          )}
        </div>
        <progress aria-label="完成周数" value={done} max={lessons.length} />
        <div className="milestones">
          {tasks.map((task, i) => (
            <label key={task}>
              <input
                type="checkbox"
                checked={Boolean(progress.marks[index] & (1 << i))}
                onChange={(e) => markTask(1 << i, e.target.checked)}
              />
              {task}
            </label>
          ))}
        </div>
        <small role="status">
          {progress.persistent
            ? '三项都勾选后算完成一周。勾选记录只保存在本浏览器的当前练习账号下。'
            : '浏览器没能读取或保存进度。离开前请另记下学到了哪一周。'}
        </small>
      </section>
      <div className="panel item">
        <article>
          {lesson
            .split('```')
            .map((part, i) =>
              i % 2 ? (
                <pre key={i}>{part.slice(part.indexOf('\n') + 1).trimEnd()}</pre>
              ) : (
                <div key={i}>
                  {part
                    .split('\n')
                    .map((line, j) =>
                      line === '<!-- citation-practice -->' ? (
                        <WrongCitation key={j} />
                      ) : line.startsWith('# ') ? (
                        <h2 key={j}>{line.slice(2)}</h2>
                      ) : line.startsWith('## ') ? (
                        <h3 key={j}>{line.slice(3)}</h3>
                      ) : line ? (
                        <p key={j}>{inline(line)}</p>
                      ) : null,
                    )}
                </div>
              ),
            )}
        </article>
      </div>
      <Challenge key={index} index={index} />
      <div className="row between return">
        <button className="outline" disabled={!index} onClick={() => move(index - 1)}>
          <I n="left" />
          上一周
        </button>
        <span>
          {index + 1} / {lessons.length}
        </span>
        <button className="primary" disabled={index === lessons.length - 1} onClick={() => move(index + 1)}>
          下一周
          <I n="right" />
        </button>
      </div>
    </section>
  );
}
