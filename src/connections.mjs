import { homedir } from 'node:os';
import path from 'node:path';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { localThinking } from './thinking.mjs';

export const settingsDir = env => path.join(env.CODEXHOST_DATA_DIR || path.join(homedir(), '.codexhost'), 'host-extension-data', 'freehand');
export const credentialName = id => 'FREEHAND_LOCAL_' + id.replaceAll('-', '').toUpperCase();
export async function readConnections(dir) {
  try {
    const doc = JSON.parse(await readFile(path.join(dir, 'connections.json'), 'utf8'));
    if (!Number.isSafeInteger(doc.revision) || !Array.isArray(doc.servers)) throw new Error('Invalid connections file.');
    return doc;
  } catch (err) {
    if (err.code === 'ENOENT') return { revision: 0, servers: [] };
    throw err;
  }
}
export async function writeConnections(dir, doc) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temp = path.join(dir, '.' + randomUUID() + '.tmp');
  try {
    await writeFile(temp, JSON.stringify(doc, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    await rename(temp, path.join(dir, 'connections.json'));
  } finally { await rm(temp, { force: true }); }
}
export function endpoint(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Enter a full API base URL, including http:// or https://.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTP or HTTPS address without credentials, query parameters or a fragment.');
  }
  return url.href.replace(/\/+$/, '');
}
export function localModels(servers) {
  return servers.flatMap(s => s.models.map(m => ({
    ref: { id: 'fh-local/' + s.id + '/' + m.id }, label: (m.label === s.name ? m.label : m.label + ' · ' + s.name).slice(0, 256),
    supportedThinkingOptionIds: localThinking(s, m),
  })));
}
export function localRoute(servers, selection) {
  if (!selection?.startsWith('fh-local/')) return null;
  const [id, ...pieces] = selection.slice('fh-local/'.length).split('/');
  const server = servers.find(s => s.id === id);
  const model = pieces.join('/');
  if (!server?.models.some(m => m.id === model)) throw new Error('This model is no longer in the catalog. Choose another model.');
  return { server, model };
}
