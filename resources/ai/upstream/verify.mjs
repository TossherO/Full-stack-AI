import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
try {
  const manifest = JSON.parse(await readFile(new URL('manifest.json', import.meta.url), 'utf8'));
  if (!/^[a-f0-9]{40}$/.test(manifest.commit) || manifest.license !== 'CC-BY-NC-SA-4.0' || manifest.files.length !== 5) throw new Error('manifest metadata invalid');
  for (const file of manifest.files) {
    const path = resolve(root, file.localPath); if (!path.startsWith(resolve(root) + sep) || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error('unsafe path/digest');
    const digest = createHash('sha256').update(await readFile(path)).digest('hex'); if (digest !== file.sha256) throw new Error(`hash mismatch: ${file.localPath}`);
  }
  const declaration = await readFile(new URL('all-in-rag/README.upstream.md', import.meta.url), 'utf8'); if (!declaration.includes('by-nc-sa/4.0')) throw new Error('license declaration missing');
  console.log('AI upstream: 5 fixed original files and non-commercial license verified.');
} catch (failure) { console.error(failure instanceof Error ? failure.message : 'AI upstream verification failed'); process.exitCode = 1; }
