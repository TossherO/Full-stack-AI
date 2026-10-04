import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { OPS_PROJECT, RELEASE_PROJECT, resolveRuntimeRoots } from '../../src/infrastructure/roots.js';

const temporary: string[] = [];
const contract = JSON.parse(readFileSync(new URL('./fixtures/runtime-root-contract.json', import.meta.url), 'utf8')) as {
  opsProject: string; nodeVersion: string;
  manifest: { project: string; releaseId: string; target: string; mode: string };
};
afterEach(() => { for (const path of temporary.splice(0)) rmSync(path, { recursive: true, force: true }); });
function fixture() {
  const directory = mkdtempSync(resolve(tmpdir(), 'researchdesk-roots-')); temporary.push(directory);
  const artifact = resolve(directory, 'artifact'), workspace = resolve(directory, 'workspace');
  mkdirSync(artifact, { mode: 0o700 }); mkdirSync(workspace, { mode: 0o700 });
  mkdirSync(resolve(workspace, '.local/ops'), { recursive: true, mode: 0o700 });
  for (const root of [artifact, workspace]) writeFileSync(resolve(root, '.nvmrc'), `${contract.nodeVersion}\n`, { mode: 0o600 });
  writeFileSync(resolve(workspace, 'README.md'), 'Synthetic workspace identity', { mode: 0o600 });
  const marker = resolve(workspace, '.local/ops/.project');
  writeFileSync(marker, `${contract.opsProject}\n`, { mode: 0o600 });
  const manifest = resolve(artifact, 'manifest.json');
  writeFileSync(manifest, JSON.stringify(contract.manifest), { mode: 0o600 });
  const environment = { RESEARCHDESK_RELEASE_ID: contract.manifest.releaseId, RESEARCHDESK_WORKSPACE_ROOT: workspace };
  return { directory, artifact, workspace, marker, manifest, environment };
}
describe('release code/state roots', () => {
  it('keeps development default and requires release variables together', () => {
    expect(contract.opsProject).toBe(OPS_PROJECT); expect(contract.manifest.project).toBe(RELEASE_PROJECT);
    expect(contract.nodeVersion).toBe(process.version);
    expect(resolveRuntimeRoots('/development', {})).toEqual({ codeRoot: '/development', workspaceRoot: '/development' });
    for (const environment of [{ RESEARCHDESK_RELEASE_ID: 'one' }, { RESEARCHDESK_WORKSPACE_ROOT: '/workspace' }, { RESEARCHDESK_RELEASE_ID: '', RESEARCHDESK_WORKSPACE_ROOT: '' }])
      expect(() => resolveRuntimeRoots('/artifact', environment)).toThrow('RESEARCHDESK_ROOT_REJECTED');
  });
  it('accepts independent marked roots without depending on cwd or README content', () => {
    const f = fixture();
    expect(() => resolveRuntimeRoots(f.artifact, {})).toThrow('ROOT_REJECTED');
    expect(resolveRuntimeRoots(f.artifact, f.environment)).toMatchObject({ codeRoot: f.artifact, workspaceRoot: f.workspace, releaseId: 'test-release', profile: { target: 'test', mode: 'reference' } });
    writeFileSync(resolve(f.workspace, 'README.md'), 'Changed public prose');
    expect(resolveRuntimeRoots(f.artifact, f.environment).workspaceRoot).toBe(f.workspace);
  });
  it('rejects a changed manifest, wrong node, insecure marker, alias and identical roots', () => {
    const f = fixture();
    expect(() => resolveRuntimeRoots(f.artifact, { ...f.environment, RESEARCHDESK_RELEASE_ID: 'wrong' })).toThrow('ROOT_REJECTED');
    expect(() => resolveRuntimeRoots(f.artifact, { ...f.environment, RESEARCHDESK_WORKSPACE_ROOT: f.artifact })).toThrow('ROOT_REJECTED');
    const alias = resolve(f.directory, 'alias'); symlinkSync(f.workspace, alias);
    expect(() => resolveRuntimeRoots(f.artifact, { ...f.environment, RESEARCHDESK_WORKSPACE_ROOT: alias })).toThrow('ROOT_REJECTED');
    chmodSync(f.marker, 0o644); expect(() => resolveRuntimeRoots(f.artifact, f.environment)).toThrow('ROOT_REJECTED');
    chmodSync(f.marker, 0o600); writeFileSync(resolve(f.artifact, '.nvmrc'), 'v0.0.0');
    expect(() => resolveRuntimeRoots(f.artifact, f.environment)).toThrow('ROOT_REJECTED');
  });
});
