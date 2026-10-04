const hash = /^[a-f0-9]{64}$/;
const paths = /^projects\/researchdesk\/(?:frontend\/dist\/[^/]+\.html|frontend\/dist\/assets\/[A-Za-z0-9_.-]+|backend\/dist\/src\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.js|backend\/migrations\/000[1-4]_[A-Za-z0-9_-]+\.sql|ai-service\/src\/researchdesk_ai\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.py)$/;
export function validateManifest(m) {
  if (!m || m.target !== 'test' || !['learner', 'reference'].includes(m.mode) || !/^[A-Za-z0-9_-]{1,100}$/.test(m.releaseId) || m.node !== '24.21.0' || !Array.isArray(m.files) || m.files.length > 1000) throw new Error('Manifest profile/runtime/files invalid.');
  const seen = new Set();
  for (const f of m.files) {
    if (!f || typeof f.path !== 'string' || !paths.test(f.path) || f.path.split('/').some(x => x === '..' || x === '.' || x.startsWith('.')) || !hash.test(f.sha256) || seen.has(f.path)) throw new Error('Unsafe/duplicate manifest file.');
    seen.add(f.path);
  }
  const required = [`projects/researchdesk/frontend/dist/ai${m.mode === 'reference' ? '-reference' : ''}.html`, 'projects/researchdesk/backend/dist/src/server.js', 'projects/researchdesk/ai-service/src/researchdesk_ai/cli.py'];
  if (required.some(path => !seen.has(path)) || [1, 2, 3, 4].some(n => ![...seen].some(path => path.startsWith(`projects/researchdesk/backend/migrations/000${n}_`)))) throw new Error('Required entry/migration missing.');
  return true;
}
