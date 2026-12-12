import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { runtime, parseModels } from './runtime.mjs';
import { credentialName, endpoint, readConnections, writeConnections } from './connections.mjs';
import { probe } from './native-tools.mjs';

const exec = promisify(execFile);
async function refreshHost() {
  const installed = process.platform === 'win32' && process.env.LOCALAPPDATA &&
    path.join(process.env.LOCALAPPDATA, 'Programs', 'codexhost', 'bin', 'codexhost.exe');
  const cli = process.env.CODEXHOST_CLI_PATH || (installed && existsSync(installed) ? installed : 'codexhost');
  try {
    const {stdout} = await exec(cli, ['harness', 'inspect', 'freehand', '--refresh', 'true', '--format', 'compact'],
      {windowsHide:true, timeout:60000});
    return JSON.parse(stdout).models?.map(m => m.id) || [];
  } catch { return []; }
}

export function activate(ctx) {
  const dir = ctx.dataDir;
  const runner = () => runtime(process.env, process.platform);
  let writes = Promise.resolve();
  function mutate(fn) {
    const next = writes.then(fn);
    writes = next.catch(() => {});
    return next;
  }
  function prepare(doc, input) {
    if (!input || typeof input !== 'object') throw new Error('Заполните форму подключения.');
    const existing = input.id ? doc.servers.find(s => s.id === input.id) : undefined;
    if (input.id && !existing) throw new Error('Подключение уже удалено. Обновите страницу.');
    const url = endpoint(input.url);
    if (existing && existing.url !== url) throw new Error('Для другого адреса добавьте новое подключение.');
    const key = input.key ?? '';
    if (typeof key !== 'string' || key.length > 8192 || /[\r\n]/.test(key)) throw new Error('Некорректный API-ключ.');
    const id = existing?.id || randomUUID();
    return { id, url, key, slot: credentialName(id) };
  }
  function revision(doc, expected) {
    if (doc.revision !== expected) throw new Error('Подключения изменились в другом окне. Обновите страницу.');
  }
  ctx.handle('list', () => readConnections(dir));
  ctx.handle('nativeModels', async () => {
    try {
      return parseModels(await (await runner()).command(['models'])).models.map(m => m.label);
    } catch { throw new Error('Не удалось получить модели. Проверьте вход и команду freehand models.'); }
  });
  ctx.handle('discover', async input => {
    const doc = await readConnections(dir);
    return probe(await runner(), prepare(doc, input));
  });
  ctx.handle('save', input => mutate(async () => {
    const doc = await readConnections(dir);
    revision(doc, input.revision);
    const request = prepare(doc, input);
    const name = String(input.name || '').trim();
    if (!name || name.length > 80) throw new Error('Введите название длиной до 80 символов.');
    if (doc.servers.some(s => s.url === request.url && s.id !== request.id)) throw new Error('Этот сервер уже добавлен.');
    const effort = input.effort || '';
    if (!['','none','low','medium','high','xhigh','max'].includes(effort)) throw new Error('Неизвестный режим рассуждения.');
    const result = await probe(await runner(), { ...request, save: true });
    const server = { id: request.id, url: request.url, name, effort, models: result.models, hasKey: result.hasKey };
    const servers = doc.servers.filter(s => s.id !== server.id);
    await writeConnections(dir, {revision: doc.revision + 1, servers: [...servers, server]});
    const ids = await refreshHost();
    return { visible: ids.includes('fh-local/' + server.id + '/' + server.models[0].id) };
  }));
  ctx.handle('remove', input => mutate(async () => {
    const doc = await readConnections(dir);
    revision(doc, input.revision);
    if (!doc.servers.some(s => s.id === input.id)) throw new Error('Подключение уже удалено.');
    await writeConnections(dir, {revision:doc.revision + 1, servers:doc.servers.filter(s => s.id !== input.id)});
    await refreshHost();
    return {};
  }));
}
