import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OPS_PROJECT = 'fullstack-ai/researchdesk/ops/v1';
export const RELEASE_PROJECT = 'fullstack-ai/researchdesk/ops/release/v1';
export function backendProjectRoot(): string {
  let directory = dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 8; depth += 1) {
    const packageFile = resolve(directory, 'package.json');
    if (existsSync(packageFile)) {
      const metadata = JSON.parse(readFileSync(packageFile, 'utf8')) as { name?: string };
      if (metadata.name === 'researchdesk-backend-learning') return directory;
    }
    directory = dirname(directory);
  }
  throw new Error('无法定位本项目后端目录。');
}
export const codeRoot = () => resolve(backendProjectRoot(), '../../..');
type Profile = { target: 'dev' | 'test'; mode: 'learner' | 'reference' };
export interface RuntimeRoots { codeRoot: string; workspaceRoot: string; releaseId?: string; profile?: Profile }
function checkedPath(path: string, kind: 'file' | 'directory', privateMode?: number) {
  const info = lstatSync(path);
  if (realpathSync(path) !== path || info.isSymbolicLink() || !(kind === 'file' ? info.isFile() : info.isDirectory())
    || info.uid !== process.getuid?.() || (info.mode & 0o022) !== 0
    || (privateMode !== undefined && (info.mode & 0o777) !== privateMode)) throw new Error('运行根目录/标记路径或权限不符');
}
/** Release markers are metadata only; credentials remain outside the artifact. */
export function resolveRuntimeRoots(artifactRoot: string, environment: NodeJS.ProcessEnv = process.env): RuntimeRoots {
  const releaseId = environment.RESEARCHDESK_RELEASE_ID;
  const configuredWorkspace = environment.RESEARCHDESK_WORKSPACE_ROOT;
  if (releaseId === undefined && configuredWorkspace === undefined) {
    if (existsSync(resolve(artifactRoot, 'manifest.json'))) throw new Error('RESEARCHDESK_ROOT_REJECTED: 发布产物必须显式设置运行根目录');
    return { codeRoot: artifactRoot, workspaceRoot: artifactRoot };
  }
  try {
    if (!releaseId || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(releaseId) || !configuredWorkspace
      || !isAbsolute(configuredWorkspace) || resolve(configuredWorkspace) !== configuredWorkspace || configuredWorkspace === artifactRoot) throw new Error();
    checkedPath(artifactRoot, 'directory'); checkedPath(configuredWorkspace, 'directory');
    const manifestPath = resolve(artifactRoot, 'manifest.json'); checkedPath(manifestPath, 'file');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
    if (manifest.project !== RELEASE_PROJECT || manifest.releaseId !== releaseId
      || (manifest.target !== 'dev' && manifest.target !== 'test') || (manifest.mode !== 'learner' && manifest.mode !== 'reference')) throw new Error();
    for (const root of [artifactRoot, configuredWorkspace]) {
      const nodeVersion = resolve(root, '.nvmrc'); checkedPath(nodeVersion, 'file');
      if (readFileSync(nodeVersion, 'utf8').trim() !== process.version) throw new Error();
    }
    checkedPath(resolve(configuredWorkspace, 'README.md'), 'file');
    const local = resolve(configuredWorkspace, '.local'); checkedPath(local, 'directory', 0o700);
    const ops = resolve(local, 'ops'); checkedPath(ops, 'directory', 0o700);
    const marker = resolve(ops, '.project'); checkedPath(marker, 'file', 0o600);
    if (readFileSync(marker, 'utf8').trim() !== OPS_PROJECT) throw new Error();
    return { codeRoot: artifactRoot, workspaceRoot: configuredWorkspace, releaseId,
      profile: { target: manifest.target as Profile['target'], mode: manifest.mode as Profile['mode'] } };
  } catch { throw new Error('RESEARCHDESK_ROOT_REJECTED: 发布根目录、版本或项目标记不符'); }
}
export const runtimeRoots = () => resolveRuntimeRoots(codeRoot());
export const workspaceRoot = () => runtimeRoots().workspaceRoot;
export function assertReleaseProfile(target: Profile['target'], mode?: Profile['mode']) {
  const roots = runtimeRoots();
  if (roots.profile && (roots.profile.target !== target || (mode && roots.profile.mode !== mode)))
    throw new Error('RESEARCHDESK_RELEASE_PROFILE_REJECTED');
  return roots;
}
