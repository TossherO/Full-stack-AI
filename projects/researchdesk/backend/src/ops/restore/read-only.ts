import type { Pool } from 'pg';
import { ReferenceAiRepository } from '../../ai/reference/repository.js';
import { ReferenceDataRepository } from '../../data/reference/repository.js';

/** Explicit restore inspection, NOT a normal runtime/migration/worker entry point. Only GET methods. */
export async function inspectRepositories(pool: Pool, owner: string, mode: 'learner' | 'reference') {
  const readOnly = await pool.query("SHOW default_transaction_read_only");
  if (readOnly.rows[0]?.default_transaction_read_only !== 'on') throw new Error('恢复检查必须使用只读连接。');
  const identity = (await pool.query('SELECT current_database() AS database,current_user AS role')).rows[0];
  if (identity?.database === 'researchdesk_test') {
    if (identity.role !== 'researchdesk_test_app') throw new Error('只读来源仅允许test app角色。');
  } else {
    if (!/^researchdesk_ops_restore_[a-z][a-z0-9_]{0,25}$/.test(identity?.database ?? '') || identity.role !== `${identity.database}_reader`) throw new Error('另库读取仅允许独立ops restore reader。');
    const marker = (await pool.query('SELECT project,source_target,source_owner,implementation,target_database,version FROM ops_restore_meta.environment')).rows;
    if (marker.length !== 1 || marker[0]?.project !== 'fullstack-ai/researchdesk/ops/restore/v1' || marker[0].source_target !== 'test' || marker[0].source_owner !== owner || marker[0].implementation !== mode || marker[0].target_database !== identity.database || marker[0].version !== 1) throw new Error('恢复库只读marker与scope不符。');
  }
  const ai = new ReferenceAiRepository(pool, mode, 'test', owner);
  const data = new ReferenceDataRepository(pool);
  const documents = await pool.query('SELECT id FROM public.documents WHERE owner_id=$1 ORDER BY id', [owner]);
  const dataTasks = await pool.query('SELECT id,status FROM public.processing_tasks WHERE owner_id=$1 ORDER BY id', [owner]);
  const aiTasks = await pool.query('SELECT id,status FROM public.ai_tasks WHERE owner_id=$1 AND implementation=$2 ORDER BY id', [owner, mode]);
  const sources = await pool.query('SELECT id FROM public.ai_source_versions WHERE owner_id=$1 AND implementation=$2 ORDER BY id', [owner, mode]);
  const approvals = await pool.query('SELECT task_id FROM public.ai_approvals WHERE owner_id=$1 ORDER BY task_id', [owner]);
  const output: Record<string, unknown> = { documents: [], notes: [], dataTasks: [], dataResults: [], aiTasks: [], aiResults: [], sources: [], approvals: [] };
  for (const row of documents.rows) { (output.documents as unknown[]).push(await data.getDocument(owner, row.id)); (output.notes as unknown[]).push(await data.listNotes(owner, row.id)); }
  for (const row of dataTasks.rows) { (output.dataTasks as unknown[]).push(await data.getTask(owner, row.id)); if (row.status === 'succeeded') (output.dataResults as unknown[]).push(await data.getResult(owner, row.id)); }
  for (const row of aiTasks.rows) { (output.aiTasks as unknown[]).push(await ai.getTask(owner, row.id)); if (row.status === 'succeeded') (output.aiResults as unknown[]).push(await ai.getResult(owner, row.id)); }
  for (const row of sources.rows) (output.sources as unknown[]).push(await ai.getSource(owner, row.id));
  for (const row of approvals.rows) (output.approvals as unknown[]).push(await ai.getApproval(owner, row.task_id));
  return output;
}
