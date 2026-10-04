import { useEffect, useMemo, useRef, useState } from 'react';
import type { ResearchApi } from '../api/contract';
import type { DocumentDetail, ResearchDocument, SummaryState } from '../types';
import { createMockApi } from '../mocks/mockApi';
import type { MockOptions } from '../mocks/mockApi';

type LoadState<T> =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string };
type Scenario = 'normal' | 'empty' | 'list-error' | 'race' | 'summary-error';
interface AsyncLabProps { api?: ResearchApi }

const options: Record<Scenario, MockOptions> = {
  normal: {},
  empty: { listMode: 'empty' },
  'list-error': { listMode: 'error' },
  race: { detailDelayMs: { 'doc-a': 1200, 'doc-b': 50, 'doc-c': 150 } },
  'summary-error': { summaryMode: 'error' },
};
const summaryNames: Record<SummaryState['status'], string> = {
  idle: '未开始', loading: '等待首片段', streaming: '模拟生成中',
  completed: '摘要完成（模拟）', cancelled: '已取消（模拟）', error: '摘要失败（模拟）',
};
const errorText = (error: unknown) => error instanceof Error ? error.message : '未知错误';

export function AsyncLab({ api: providedApi }: AsyncLabProps) {
  const [scenario, setScenario] = useState<Scenario>('normal');
  const [listAttempt, setListAttempt] = useState(0);
  const [detailAttempt, setDetailAttempt] = useState(0);
  const api = useMemo(() => providedApi ?? createMockApi(options[scenario]), [providedApi, scenario]);
  const [list, setList] = useState<LoadState<ResearchDocument[]>>({ status: 'loading' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LoadState<DocumentDetail>>({ status: 'idle' });
  const [summary, setSummary] = useState<SummaryState>({ status: 'idle', text: '' });
  const listGeneration = useRef(0);
  const detailGeneration = useRef(0);
  const summaryGeneration = useRef(0);
  const summaryController = useRef<AbortController | null>(null);

  useEffect(() => {
    const generation = ++listGeneration.current;
    const controller = new AbortController();
    setList({ status: 'loading' });
    setSelectedId(null);
    setDetail({ status: 'idle' });
    void (async () => {
      try {
        const documents = await api.listDocuments({ signal: controller.signal });
        if (controller.signal.aborted || generation !== listGeneration.current) return;
        setList({ status: 'ready', data: documents });
        setSelectedId(documents[0]?.id ?? null);
      } catch (error) {
        if (controller.signal.aborted || generation !== listGeneration.current) return;
        setList({ status: 'error', message: errorText(error) });
      }
    })();
    return () => {
      ++listGeneration.current;
      controller.abort();
    };
  }, [api, listAttempt]);

  useEffect(() => {
    const generation = ++detailGeneration.current;
    if (!selectedId) {
      setDetail({ status: 'idle' });
      return;
    }
    const controller = new AbortController();
    setDetail({ status: 'loading' });
    void (async () => {
      try {
        const document = await api.getDocument(selectedId, { signal: controller.signal });
        if (controller.signal.aborted || generation !== detailGeneration.current) return;
        setDetail({ status: 'ready', data: document });
      } catch (error) {
        if (controller.signal.aborted || generation !== detailGeneration.current) return;
        setDetail({ status: 'error', message: errorText(error) });
      }
    })();
    return () => {
      ++detailGeneration.current;
      controller.abort();
    };
  }, [api, selectedId, detailAttempt]);

  // 选择变化、API 替换和卸载都清理旧流；不只在点击停止时处理取消。
  useEffect(() => {
    setSummary({ status: 'idle', text: '' });
    return () => {
      ++summaryGeneration.current;
      summaryController.current?.abort();
      summaryController.current = null;
    };
  }, [api, selectedId]);

  async function startSummary() {
    if (!selectedId || detail.status !== 'ready') return;
    const generation = ++summaryGeneration.current;
    summaryController.current?.abort();
    const controller = new AbortController();
    summaryController.current = controller;
    let text = '';
    setSummary({ status: 'loading', text });
    try {
      for await (const chunk of api.streamSummary(selectedId, { signal: controller.signal })) {
        if (controller.signal.aborted || generation !== summaryGeneration.current) return;
        text += chunk;
        setSummary({ status: 'streaming', text });
      }
      if (controller.signal.aborted || generation !== summaryGeneration.current) return;
      setSummary({ status: 'completed', text });
    } catch (error) {
      if (generation !== summaryGeneration.current) return;
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        setSummary({ status: 'cancelled', text });
      } else {
        setSummary({ status: 'error', text, message: errorText(error) });
      }
    } finally {
      if (summaryController.current === controller) summaryController.current = null;
    }
  }

  function stopSummary() {
    ++summaryGeneration.current;
    summaryController.current?.abort();
    summaryController.current = null;
    setSummary((previous) => previous.status === 'loading' || previous.status === 'streaming'
      ? { status: 'cancelled', text: previous.text } : previous);
  }

  const busy = summary.status === 'loading' || summary.status === 'streaming';
  const scenarios: { id: Scenario; label: string }[] = [
    { id: 'normal', label: '正常条件' }, { id: 'empty', label: '空列表条件' },
    { id: 'list-error', label: '列表失败条件' }, { id: 'race', label: 'A 慢 B 快条件' },
    { id: 'summary-error', label: '摘要失败条件' },
  ];

  return (
    <section aria-labelledby="async-lab-heading">
      <h2 id="async-lab-heading">异步实验：迟到结果、资源清理与模拟摘要</h2>
      <p className="notice">纯本地 Mock，不是 SSE 或模型输出。取消会清理自写 Mock 的资源；额外用请求序号忽略不遵守取消的旧接口。前端停止不能证明未来后端任务已终止。</p>
      <fieldset className="panel">
        <legend>固定模拟条件</legend>
        <div className="actions">
          {scenarios.map((item) => <button key={item.id} type="button" aria-pressed={scenario === item.id}
            onClick={() => { setScenario(item.id); setListAttempt((previous) => previous + 1); }}>{item.label}</button>)}
        </div>
        <p className="muted">列表失败条件会持续失败；切回正常条件再重试。A 慢 B 快条件下，打开 B，等待超过 1200ms 后仍应是 B。注入自定义 API 时，行为由该 API 决定。</p>
        <button type="button" className="secondary" onClick={() => setListAttempt((previous) => previous + 1)}>重新加载资料</button>
      </fieldset>
      <div className="workspace">
        <section className="panel" aria-labelledby="async-list-heading">
          <h3 id="async-list-heading">异步资料列表</h3>
          <p role="status" aria-label="资料读取状态">{list.status === 'loading' ? '正在读取资料…'
            : list.status === 'ready' ? `读取完成：${list.data.length} 条资料。`
              : list.status === 'error' ? '资料读取失败。' : '未读取。'}</p>
          {list.status === 'error' && <p role="alert">{list.message}</p>}
          {list.status === 'ready' && list.data.length === 0 && <p>资料为空，没有可选项目。</p>}
          {list.status === 'ready' && <ul className="document-list">
            {list.data.map((document) => <li key={document.id}>
              <button type="button" className="document-button" aria-pressed={document.id === selectedId}
                onClick={() => setSelectedId(document.id)}>打开 {document.title}</button>
            </li>)}
          </ul>}
        </section>
        <section className="panel" aria-labelledby="async-detail-heading">
          <h3 id="async-detail-heading">异步详情与摘要</h3>
          <p role="status" aria-label="详情读取状态">{detail.status === 'loading' ? '正在读取详情…'
            : detail.status === 'ready' ? `详情已就绪：${detail.data.id}`
              : detail.status === 'error' ? '详情读取失败。' : '请选择资料。'}</p>
          {detail.status === 'error' && <><p role="alert">{detail.message}</p>
            <button type="button" onClick={() => setDetailAttempt((previous) => previous + 1)}>重新读取详情</button></>}
          {detail.status === 'ready' && <><h4>{detail.data.title}</h4><p>{detail.data.content}</p></>}
          <div className="actions">
            <button type="button" disabled={detail.status !== 'ready' || busy} onClick={() => { void startSummary(); }}>生成模拟摘要</button>
            <button type="button" className="secondary" disabled={!busy} onClick={stopSummary}>停止模拟摘要</button>
          </div>
          <p role="status" aria-label="摘要状态">{summaryNames[summary.status]}</p>
          {summary.status === 'error' && <p role="alert">{summary.message}</p>}
          <output className="summary-text" aria-label="模拟摘要文本" aria-live="off">{summary.text || '尚无摘要文本。'}</output>
          <p className="muted">停止保留已生成文本；再次生成会从头重试。内容按文本显示，不解析 HTML。</p>
        </section>
      </div>
    </section>
  );
}
