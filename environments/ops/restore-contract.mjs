import { createHash, randomUUID } from 'node:crypto';
export const RESTORE_PROJECT = 'fullstack-ai/researchdesk/ops/restore/v1';
export const SOURCE_PROJECT = 'fullstack-ai/researchdesk';
export const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const PUBLIC_TABLES = ['users', 'documents', 'notes', 'processing_tasks', 'processing_results', 'data_requests', 'ai_source_versions', 'ai_chunks', 'ai_tasks', 'ai_task_sources', 'ai_requests', 'ai_results', 'ai_approvals', 'ai_document_flags', 'ai_call_reservations'];
export const CHECKPOINT_TABLES = ['checkpoint_migrations', 'ai_environment', 'checkpoints', 'checkpoint_blobs', 'checkpoint_writes', 'ai_call_consumptions'];
export const NO_LOGIN_HASH = 'OPS_RESTORE_NO_LOGIN';
export function parseArguments(args) {
  const values = Object.create(null);
  const allowed = new Set(['target', 'implementation', 'owner', 'database', 'run-manifest']);
  for (const arg of args) {
    const match = /^--([a-z-]+)=(.+)$/.exec(arg);
    if (!match || !allowed.has(match[1]) || Object.hasOwn(values, match[1])) throw new Error('恢复参数非法/重复；仅接受明确的 --key=value。');
    values[match[1]] = match[2];
  }
  if ((values.target ?? 'test') !== 'test' || !['learner', 'reference'].includes(values.implementation ?? 'reference') || !UUID.test(values.owner ?? '')) throw new Error('恢复仅接受test、明确模式与本轮canonical owner UUID。');
  const database = values.database ?? `researchdesk_ops_restore_r${randomUUID().replaceAll('-', '').slice(0, 16)}`;
  if (!/^researchdesk_ops_restore_[a-z][a-z0-9_]{0,25}$/.test(database)) throw new Error('拒绝未知恢复数据库名、dev/test或过长名称。');
  return { target: 'test', implementation: values.implementation ?? 'reference', owner: values.owner, database, ownerRole: `${database}_owner`, readerRole: `${database}_reader`, runManifest: values['run-manifest'] };
}
export function literal(value) { return `'${String(value).replaceAll("'", "''")}'`; }
export function stable(value) { if (Array.isArray(value)) return value.map(stable); if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])); return value; }
export function digest(value) { return createHash('sha256').update(JSON.stringify(stable(value))).digest('hex'); }
export function validateRunManifest(manifest, scope) {
  const owners = manifest?.fixture?.owners ?? (manifest?.fixture?.owner ? [manifest.fixture.owner] : []);
  if (manifest?.project !== 'fullstack-ai/researchdesk/ops/v1' || manifest.schemaVersion !== 1 || manifest.target !== 'test' || manifest.implementation !== scope.implementation || manifest.mode !== scope.implementation || !Array.isArray(owners) || !owners.includes(scope.owner) || manifest.fixture.marker !== 'synthetic-ops-v1' || manifest.frozen !== true || !Array.isArray(manifest.processes) || manifest.processes.some(p => p.stopped !== true)) throw new Error('本轮ops manifest的目标/模式/合成owner/静止窗口未确认。');
  return true;
}
export function rowPredicates(owner, mode) {
  if (!UUID.test(owner) || !['learner', 'reference'].includes(mode)) throw new Error('不合法的导出scope。');
  const user = literal(owner), implementation = literal(mode);
  const tasks = `SELECT id FROM public.ai_tasks WHERE owner_id=${user} AND implementation=${implementation}`;
  const sources = `SELECT id FROM public.ai_source_versions WHERE owner_id=${user} AND implementation=${implementation}`;
  const docs = `SELECT id FROM public.documents WHERE owner_id=${user}`;
  const dataTasks = `SELECT id FROM public.processing_tasks WHERE owner_id=${user}`;
  return {
    users: `id=${user}`, documents: `owner_id=${user}`, notes: `document_id IN (${docs})`,
    processing_tasks: `owner_id=${user}`, processing_results: `task_id IN (${dataTasks})`, data_requests: `owner_id=${user}`,
    ai_source_versions: `owner_id=${user} AND implementation=${implementation}`, ai_chunks: `source_version_id IN (${sources})`,
    ai_tasks: `owner_id=${user} AND implementation=${implementation}`, ai_task_sources: `task_id IN (${tasks})`,
    ai_requests: `owner_id=${user} AND implementation=${implementation}`, ai_results: `task_id IN (${tasks})`,
    ai_approvals: `owner_id=${user} AND task_id IN (${tasks})`, ai_document_flags: `owner_id=${user}`, ai_call_reservations: `task_id IN (${tasks})`,
  };
}
export function checkpointPredicates(threads, tasks) {
  if (!threads.length || threads.some(t => !/^rd:test:(learner|reference):ai:[a-f0-9-]{36}$/.test(t)) || !tasks.length || tasks.some(t => !UUID.test(t))) throw new Error('checkpoint scope不明确。');
  const threadScope = `thread_id IN (${threads.map(literal).join(',')})`;
  return { checkpoint_migrations: 'true', ai_environment: 'true', checkpoints: threadScope, checkpoint_blobs: threadScope, checkpoint_writes: threadScope, ai_call_consumptions: `task_id IN (${tasks.map(literal).join(',')})` };
}
export function validateBundle(bundle, scope) {
  if (!bundle || Object.keys(bundle.public ?? {}).sort().join() !== [...PUBLIC_TABLES].sort().join()) throw new Error('业务表导出白名单不完整/含未知表。');
  const rows = bundle.public;
  if (rows.users.length !== 1 || rows.users[0].id !== scope.owner || !/^ops_[a-f0-9]+_(alice|bob)$/.test(rows.users[0].username) || rows.users[0].password_hash !== NO_LOGIN_HASH) throw new Error('只允许本轮合成ops账户，且不得保存真实密码hash。');
  const ids = key => new Set(rows[key].map(row => row.id));
  const documentIds = ids('documents'), dataIds = ids('processing_tasks'), sourceIds = ids('ai_source_versions'), taskIds = ids('ai_tasks'), approvalIds = ids('ai_approvals');
  if (!documentIds.size || documentIds.size > 20 || !dataIds.size || dataIds.size > 16 || taskIds.size < 3 || taskIds.size > 16 || !rows.notes.length) throw new Error('合成资料/数据任务/AI三场景不完整或超出教学上限。');
  const owned = ['documents', 'processing_tasks', 'data_requests', 'ai_source_versions', 'ai_tasks', 'ai_requests', 'ai_approvals', 'ai_document_flags'];
  for (const table of owned) if (rows[table].some(row => row.owner_id !== scope.owner)) throw new Error('导出包含其他owner。');
  for (const table of ['ai_tasks', 'ai_source_versions', 'ai_requests']) if (rows[table].some(row => row.implementation !== scope.implementation)) throw new Error('导出混入另一implementation。');
  if (rows.notes.some(row => !documentIds.has(row.document_id)) || rows.processing_tasks.some(row => !documentIds.has(row.document_id)) || rows.processing_results.some(row => !dataIds.has(row.task_id)) || rows.data_requests.some(row => !dataIds.has(row.task_id))) throw new Error('数据章节外键scope越界。');
  if (rows.ai_source_versions.some(row => !documentIds.has(row.document_id) || createHash('sha256').update(row.content).digest('hex') !== row.content_hash) || rows.ai_chunks.some(row => !sourceIds.has(row.source_version_id))) throw new Error('来源外键/hash不一致。');
  for (const chunk of rows.ai_chunks) { const source = rows.ai_source_versions.find(row => row.id === chunk.source_version_id); if (Array.from(source.content).slice(chunk.start_offset, chunk.end_offset).join('') !== chunk.text || chunk.embedding?.length !== 32) throw new Error('chunk坐标或向量恢复不完整。'); }
  for (const table of ['ai_task_sources', 'ai_requests', 'ai_results', 'ai_approvals', 'ai_call_reservations']) if (rows[table].some(row => !taskIds.has(row.task_id))) throw new Error('AI task关系scope越界。');
  if (rows.ai_task_sources.some(row => !sourceIds.has(row.source_version_id)) || rows.ai_document_flags.some(row => !documentIds.has(row.document_id) || !approvalIds.has(row.approval_id))) throw new Error('source/approval关系scope越界。');
  for (const task of rows.processing_tasks) if (createHash('sha256').update(task.input_text).digest('hex') !== task.input_sha256) throw new Error('数据任务输入hash不一致。');
  for (const result of rows.processing_results) { const task = rows.processing_tasks.find(t => t.id === result.task_id); if (result.stats?.inputSha256 !== task.input_sha256 || result.document_id !== task.document_id || result.document_version !== task.document_version) throw new Error('数据任务结果绑定不一致。'); }
  for (const task of rows.ai_tasks) if (task.config?.model !== 'fake-v1' || task.config?.embedding !== 'mock-v1') throw new Error('合成恢复仅fake/mock任务。');
  for (const result of rows.ai_results) for (const citation of result.output?.citations ?? []) { const source = rows.ai_source_versions.find(s => s.id === citation.sourceVersionId), chunk = rows.ai_chunks.find(c => c.id === citation.chunkId); if (!source || !chunk || chunk.source_version_id !== source.id || source.document_id !== citation.documentId || source.document_version !== citation.documentVersion || !rows.ai_task_sources.some(s => s.task_id === result.task_id && s.source_version_id === source.id) || citation.end <= citation.start || Array.from(source.content).slice(citation.start, citation.end).join('') !== citation.quote) throw new Error('AI结果引用坐标/版本/授权task来源不一致。'); }
  if (!rows.processing_results.length || !rows.data_requests.length || !rows.ai_tasks.some(t => t.status === 'succeeded' && t.operation === 'answer') || !rows.ai_tasks.some(t => t.status === 'waiting_approval' && t.operation === 'archive_proposal')) throw new Error('必须有真实成功问答、待审批与数据结果。');
  if (rows.ai_tasks.some(t => ['running', 'queued', 'cancel_requested'].includes(t.status) || t.lease_until || t.dispatch_lease) || rows.processing_tasks.some(t => t.status === 'running' || t.execution_lease_at || t.dispatch_lease_at)) throw new Error('夹具仍在运行/派发，不能恢复演练。');
  const checkpoints = bundle.checkpoint?.[scope.implementation];
  if (!checkpoints || Object.keys(checkpoints).sort().join() !== [...CHECKPOINT_TABLES].sort().join()) throw new Error('本mode checkpoint表不完整。');
  for (const mode of ['learner', 'reference']) { const tables = bundle.checkpoint[mode]; if (!tables || Object.keys(tables).sort().join() !== [...CHECKPOINT_TABLES].sort().join() || tables.ai_environment.length !== 1 || tables.ai_environment[0].project !== 'fullstack-ai/researchdesk/ai/v1' || tables.ai_environment[0].target !== 'test' || tables.ai_environment[0].implementation !== mode || !tables.checkpoint_migrations.length) throw new Error('checkpoint双schema结构/原始环境元数据不完整。'); if (mode !== scope.implementation && ['checkpoints', 'checkpoint_blobs', 'checkpoint_writes', 'ai_call_consumptions'].some(name => tables[name].length)) throw new Error('另一mode不得导出别人运行数据。'); }
  const threads = new Set(rows.ai_tasks.map(t => t.thread_id));
  if (rows.ai_tasks.some(t => t.thread_id !== `rd:test:${scope.implementation}:ai:${t.id}`)) throw new Error('thread映射并非本轮task。');
  for (const name of ['checkpoints', 'checkpoint_blobs', 'checkpoint_writes']) if (checkpoints[name].some(row => !threads.has(row.thread_id))) throw new Error('导出包含别人的checkpoint。');
  const reservations = new Map(rows.ai_call_reservations.map(r => [r.call_id, r]));
  if (checkpoints.ai_call_consumptions.some(row => !taskIds.has(row.task_id) || !reservations.has(row.call_id) || reservations.get(row.call_id).id !== row.reservation_id || reservations.get(row.call_id).run_id !== row.run_id || reservations.get(row.call_id).input_hash !== row.input_hash)) throw new Error('调用许可消费绑定不完整。');
  if (!rows.ai_call_reservations.some(row => row.status === 'unknown' && checkpoints.ai_call_consumptions.some(c => c.call_id === row.call_id))) throw new Error('缺少已消费且unknown的许可演练。');
  if (Buffer.byteLength(JSON.stringify(bundle)) > 16 * 1024 * 1024) throw new Error('合成恢复行集超出16MiB上限。');
  return { publicCounts: Object.fromEntries(PUBLIC_TABLES.map(table => [table, rows[table].length])), checkpointCounts: Object.fromEntries(CHECKPOINT_TABLES.map(table => [table, checkpoints[table].length])), threads: [...threads], waitingThreads: rows.ai_tasks.filter(t => t.status === 'waiting_approval').map(t => t.thread_id) };
}
/** Target already has explicit vector extension/public schema; omit just duplicate schema/extension entries. */
export function restoreToc(list) { return list.split('\n').filter(line => !/\bSCHEMA - public(?:\s|$)/.test(line) && !/\bEXTENSION - vector(?:\s|$)/.test(line) && !/\bCOMMENT - EXTENSION vector(?:\s|$)/.test(line)).join('\n') + '\n'; }
