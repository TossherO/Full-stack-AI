import { readFileSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
const directory = fileURLToPath(new URL('./upstream/', import.meta.url));
const manifest = JSON.parse(readFileSync(resolve(directory, 'manifest.json'), 'utf8'));
if (manifest.schemaVersion !== 1 || manifest.files.length !== 7 || manifest.files.filter(x => x.kind !== 'original license' && x.kind !== 'original prose license' && x.kind !== 'original code license').length !== 4) throw new Error('Expected exactly four fixed documents and three licenses.');
const names = new Set();
for (const file of manifest.files) {
  if (!file || typeof file.file !== 'string' || basename(file.file) !== file.file || names.has(file.file) || !/^[a-f0-9]{40}$/.test(file.commit) || !file.url.startsWith(`https://raw.githubusercontent.com/`) || !file.url.includes(`/${file.commit}/`) || file.changes !== 'none') throw new Error('Invalid upstream manifest identity.');
  names.add(file.file);
  const path = resolve(directory, file.file), stat = lstatSync(path), bytes = readFileSync(path);
  if (!stat.isFile() || stat.isSymbolicLink() || bytes.length !== file.bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error(`Upstream checksum mismatch: ${file.file}`);
}
console.info(JSON.stringify({ fixedDocuments: 4, licenses: 3, bytes: manifest.files.reduce((n, x) => n + x.bytes, 0), unchanged: true, checksumVerified: true }));
