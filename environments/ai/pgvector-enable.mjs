import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { userInfo } from 'node:os';
import { root, privateFile, safePath } from './native-ai-control.mjs';
const installation = 'pgvector/v0.8.7/f37c13f68b57d2c3472b2214fbcff699d6d34876';
const marker = resolve(root, '.local/ai/.pgvector-installed');
try {
  if (process.argv.slice(2).join(' ') === 'mark-installed') {
    safePath(marker);
    const control = resolve(root, '.local/backend/postgresql-18.6/share/extension/vector.control');
    safePath(control);
    if (!readFileSync(control, 'utf8').includes("default_version = '0.8.7'")) throw new Error('extension version');
    if (!existsSync(marker)) writeFileSync(marker, `${installation}\n`, { flag: 'wx', mode: 0o600 });
    if (readFileSync(marker, 'utf8').trim() !== installation) throw new Error('marker');
  } else {
    const [flag, target, ...extra] = process.argv.slice(2);
    if (flag !== '--target' || !['dev', 'test'].includes(target) || extra.length) throw new Error('explicit target');
    privateFile(marker);
    if (readFileSync(marker, 'utf8').trim() !== installation) throw new Error('installation marker');
    const cluster = resolve(root, `.local/backend/clusters/${target}`); safePath(cluster);
    privateFile(resolve(cluster, '.project'));
    if (readFileSync(resolve(cluster, '.project'), 'utf8').trim() !== `fullstack-ai/researchdesk/${target}/v1`) throw new Error('cluster marker');
    const sql = `DO $$ BEGIN IF (SELECT count(*) FROM backend_meta.environment) <> 1 OR (SELECT project||'/'||target||'/v'||version FROM backend_meta.environment) IS DISTINCT FROM 'fullstack-ai/researchdesk/${target}/v1' THEN RAISE EXCEPTION 'wrong marker'; END IF; IF EXISTS(SELECT 1 FROM pg_extension WHERE extname='vector' AND extversion<>'0.8.7') THEN RAISE EXCEPTION 'unknown existing extension'; END IF; END $$;
      CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
      SELECT extversion FROM pg_extension WHERE extname='vector';
      SELECT '[1,0,0]'::public.vector <=> '[0,1,0]'::public.vector;`;
    const result = spawnSync(resolve(root, '.local/backend/postgresql-18.6/bin/psql'), ['-X','-A','-t','-v','ON_ERROR_STOP=1','-h',resolve(cluster,'socket'),'-p',String(target==='dev'?15432:15433),'-U',userInfo().username,'-d',`researchdesk_${target}`], { input: sql, encoding: 'utf8', timeout: 10000, env: { PATH: process.env.PATH, LANG: 'C.UTF-8', PGCONNECT_TIMEOUT: '2' } });
    if (result.status !== 0 || !result.stdout.trim().endsWith('0.8.7\n1')) throw new Error('extension verification');
    console.log(`pgvector0.8.7 ${target}：明确集群管理员启用与exact距离验证通过。`);
  }
} catch { console.error('pgvector初始化拒绝：固定来源/目标/marker/版本或管理员验证失败。'); process.exitCode = 1; }
