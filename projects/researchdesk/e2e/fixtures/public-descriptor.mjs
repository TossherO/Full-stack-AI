import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { basename, resolve } from 'node:path';
const allowed = (value, keys, label) => {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key)) || keys.some(key => !Object.hasOwn(value, key))) {
    throw new Error(`Invalid public browser descriptor ${label}; private fields are forbidden.`);
  }
};
const bounded = (value, min, max) => typeof value === 'string' && value.length >= min && value.length <= max;
/** Accept only the intentionally public contract, never general env/DSN files. */
export function validatePublicDescriptor(value) {
  allowed(value, ['schemaVersion', 'target', 'mode', 'runId', 'releaseId', 'baseURL', 'accounts', 'documents'], 'root');
  if (value.schemaVersion !== 1 || value.target !== 'test' || !['reference', 'learner'].includes(value.mode) || value.baseURL !== 'http://127.0.0.1:4173' || typeof value.runId !== 'string' || !/^[A-Za-z0-9_-]{8,100}$/.test(value.runId) || !bounded(value.releaseId, 1, 100)) throw new Error('Invalid browser target, mode, identity or loopback origin.');
  allowed(value.accounts, ['alice', 'bob'], 'accounts');
  allowed(value.documents, ['alice', 'bob'], 'documents');
  for (const name of ['alice', 'bob']) {
    const account = value.accounts[name];
    allowed(account, ['username', 'password'], 'synthetic account');
    if (!bounded(account.username, 1, 64) || !bounded(account.password, 8, 256)) throw new Error('Invalid synthetic account.');
    const documents = value.documents[name];
    if (!Array.isArray(documents) || documents.length < (name === 'alice' ? 2 : 1) || documents.length > 5) throw new Error('Expected two Alice documents and one Bob document.');
    for (const document of documents) {
      allowed(document, ['id', 'title', 'content', 'version'], 'synthetic document');
      if (typeof document.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(document.id) || !bounded(document.title, 1, 120) || !bounded(document.content, 8, 8000) || !Number.isSafeInteger(document.version) || document.version < 1) throw new Error('Invalid synthetic document.');
    }
  }
  if (value.accounts.alice.username === value.accounts.bob.username) throw new Error('Two independent synthetic identities are required.');
  const ids = [...value.documents.alice, ...value.documents.bob].map(document => document.id);
  if (new Set(ids).size !== ids.length) throw new Error('Synthetic documents must have independent IDs.');
  return value;
}
export function readPublicDescriptor(filename) {
  const path = resolve(filename);
  if (basename(path) !== 'browser-public.json') throw new Error('Only browser-public.json may be read.');
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024 || realpathSync(path) !== path) throw new Error('Browser descriptor must be a bounded regular non-symlink file.');
  if (process.platform !== 'win32' && (stat.mode & 0o077) !== 0) throw new Error('Synthetic browser credentials require file mode 600.');
  return validatePublicDescriptor(JSON.parse(readFileSync(path, 'utf8')));
}
