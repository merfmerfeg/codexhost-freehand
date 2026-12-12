export function mount(root, api) {
  const node = (tag, value, cls) => {
    const el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    if (cls) el.className = cls;
    return el;
  };
  const button = (text, action, cls) => {
    const b = node('button', text, cls);
    b.type = 'button'; b.addEventListener('click', action);
    return b;
  };
  const invoke = (method, params = {}) => api.backend.invoke(method, params);
  const wrap = node('section', undefined, 'fh-page');
  const header = node('header');
  const title = node('h1', 'Подключения');
  const add = button('Добавить сервер', () => edit(), 'primary');
  header.append(title, add);
  const native = node('details', undefined, 'native');
  const summary = node('summary', 'Основное подключение FreeHand');
  const nativeBody = node('p', 'Получаем модели…');
  native.append(summary, nativeBody);
  const list = node('section');
  const editor = node('section');
  const status = node('p', '', 'status');
  status.setAttribute('role','status');
  wrap.append(header, native, editor, list, status);
  root.replaceChildren(wrap);
  let doc, active = true;
  const errorText = e => String(e?.message || e);
  const tell = (s, bad = false) => { status.textContent = s; status.className = bad ? 'status error' : 'status'; };
  const hideEditor = () => { editor.replaceChildren(); add.disabled = !doc; };
  async function load() {
    doc = await invoke('list');
    if (!active) return;
    add.disabled = false; list.replaceChildren();
    if (!doc.servers.length) list.append(node('p', 'Локальные серверы ещё не добавлены.', 'empty'));
    for (const server of doc.servers) {
      const row = node('article');
      const details = node('div', undefined, 'server-info');
      details.append(node('h2', server.name), node('p', server.url, 'address'));
      const models = node('ul', undefined, 'models');
      for (const m of server.models) models.append(node('li', m.label));
      details.append(models);
      row.append(details, button('Настроить', () => edit(server)));
      list.append(row);
    }
  }
  function edit(server) {
    const form = node('form');
    form.className = 'editor';
    form.append(node('h2', server ? server.name : 'Добавить сервер'));
    const field = (label, type, value, placeholder) => {
      const l = node('label', label);
      const i = node('input'); i.type = type; i.value = value || '';
      i.placeholder = placeholder || ''; i.autocomplete = type === 'password' ? 'new-password' : 'off';
      l.append(i); form.append(l); return i;
    };
    const name = field('Название', 'text', server?.name, 'Например, Bonsai'); name.maxLength = 80; name.required = true;
    const url = field('Адрес API', 'url', server?.url, 'http://server:8000/v1'); url.required = true; url.readOnly = Boolean(server);
    const key = field('API-ключ', 'password', '', server?.hasKey ? 'Ключ сохранён. Введите новый для замены' : 'Если требуется сервером');
    const advanced = node('details');
    advanced.append(node('summary', 'Дополнительные параметры'));
    const l = node('label', 'Уровень рассуждения по умолчанию');
    const effort = node('select');
    for (const v of ['', 'none','low','medium','high','xhigh','max']) {
      const opt = node('option', v || 'По умолчанию в FreeHand'); opt.value = v; effort.append(opt);
    }
    effort.value = server?.effort || ''; l.append(effort); advanced.append(l); form.append(advanced);
    const found = node('p', '', 'status'); found.setAttribute('role', 'status'); form.append(found);
    const actions = node('div', undefined, 'actions');
    const data = () => ({ ...(server ? {id:server.id} : {}), revision:doc.revision, name:name.value, url:url.value, key:key.value, effort:effort.value });
    const controls = () => [...form.querySelectorAll('button,input,select')];
    async function perform(action) {
      controls().forEach(b => { b.disabled = true; });
      try { await action(); }
      catch (e) { found.textContent = errorText(e); found.className = 'status error'; }
      finally { controls().forEach(b => { b.disabled = false; }); }
    }
    const discover = button('Получить модели', () => {
      if (!url.reportValidity()) return;
      perform(async () => {
        found.textContent = 'Запрашиваем каталог…'; found.className = 'status';
        const r = await invoke('discover', data());
        found.textContent = 'Доступные модели (' + r.models.length + '): ' + r.models.map(m => m.label).join(', ');
      });
    });
    const save = node('button', 'Сохранить', 'primary'); save.type = 'submit';
    form.addEventListener('submit', e => {
      e.preventDefault(); perform(async () => {
        found.textContent = 'Проверяем подключение…'; found.className = 'status';
        const result = await invoke('save', data()); key.value = '';
        hideEditor(); await load();
        tell(result.visible ? 'Подключение сохранено. Модели доступны в новом чате FreeHand.' :
          'Подключение сохранено. Обновите каталог FreeHand в настройках исполнителей.');
      });
    });
    actions.append(save, discover, button('Отмена', hideEditor));
    if (server) {
      const remove = button('Убрать из каталога', () => {
        if (confirmation.hidden) { confirmation.hidden = false; return; }
      }, 'danger');
      const confirmation = node('div', undefined, 'confirmation');
      confirmation.hidden = true;
      confirmation.append(node('p','Убрать сервер из списка новых чатов? Ключ останется в FreeHand для существующих сессий.'),
        button('Убрать', () => perform(async () => {
          await invoke('remove', {id:server.id,revision:doc.revision});
          hideEditor(); await load(); tell('Сервер убран из каталога.');
        }), 'danger'), button('Оставить', () => { confirmation.hidden = true; }));
      actions.append(remove); form.append(actions, confirmation);
    } else form.append(actions);
    editor.replaceChildren(form); add.disabled = true; tell(''); name.focus();
  }
  add.disabled = true;
  load().catch(e => tell(errorText(e), true));
  invoke('nativeModels').then(models => {
    if (!active) return;
    summary.textContent += ' (' + models.length + ')';
    nativeBody.textContent = models.join(', ');
  }).catch(e => { nativeBody.textContent = errorText(e); });
  return () => { active = false; wrap.remove(); };
}
