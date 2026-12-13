const paths = {
  cloud: 'M4.4 12.5a3.4 3.4 0 0 1-.3-6.8 4.4 4.4 0 0 1 8.4 1.1 2.9 2.9 0 0 1-.2 5.7z',
  server: 'M3 2.5h10q1 0 1 1v3q0 1-1 1H3q-1 0-1-1v-3q0-1 1-1z M3 9h10q1 0 1 1v2.5q0 1-1 1H3q-1 0-1-1V10q0-1 1-1z M4.6 5h1 M4.6 11.3h1',
  plus: 'M8 3v10M3 8h10',
  edit: 'm3 10 7.6-7.6a1.5 1.5 0 0 1 2.1 2.1L5.1 12.1 2.5 13z M9.4 3.6l2.1 2.1',
  chevron: 'm5.5 3.5 4.5 4.5-4.5 4.5',
  back: 'M13 8H3m5-5L3 8l5 5',
  check: 'm2.5 8.5 3.3 3.3 7.7-8',
  alert: 'M8 2a6 6 0 1 1 0 12A6 6 0 1 1 8 2z M8 5v3.6 M8 11h.01',
};

function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'fh-icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

function button(label, action, cls, glyph) {
  const el = node('button', cls);
  el.type = 'button';
  if (glyph) el.append(icon(glyph));
  el.append(label);
  el.addEventListener('click', action);
  return el;
}

function modelCount(n) {
  return n + (n === 1 ? ' model' : ' models');
}

function modelList(labels) {
  const ul = node('ul', 'fh-models');
  ul.setAttribute('aria-label', 'Models');
  for (const label of labels) ul.append(node('li', '', label));
  return ul;
}

function notice(el, message = '', kind = '') {
  el.className = 'fh-status' + (kind ? ' fh-' + kind : '');
  el.replaceChildren();
  if (kind) el.append(icon(kind === 'error' ? 'alert' : 'check'));
  if (message) el.append(node('span', '', message));
}

export function mount(root, api) {
  const invoke = (method, params = {}) => api.backend.invoke(method, params);
  const wrap = node('section', 'fh-page');
  wrap.lang = 'en';
  const overview = node('div');
  const editor = node('div', 'fh-editor');
  const status = node('div', 'fh-status');
  status.setAttribute('role', 'status');
  const intro = node('header', 'fh-heading');
  intro.append(node('h1', '', 'Connections'), node('p', 'fh-muted', 'In a new chat, select FreeHand, then choose a model and its reasoning mode if available. Crew roles use the same catalog.'));
  const provider = node('details', 'fh-provider');
  const summary = node('summary', 'fh-provider-row');
  const cloud = node('span', 'fh-tile');
  cloud.append(icon('cloud'));
  const providerText = node('span', 'fh-stack');
  providerText.append(node('strong', '', 'Primary provider'), node('span', 'fh-caption', 'Managed in the FreeHand CLI'));
  const count = node('span', 'fh-count', 'Loading…');
  summary.append(cloud, providerText, count, icon('chevron'));
  const catalog = node('div', 'fh-catalog');
  provider.append(summary, catalog);
  const group = node('section', 'fh-servers');
  const bar = node('header', 'fh-bar');
  const add = button('Add server', () => edit(), 'fh-primary', 'plus');
  add.disabled = true;
  bar.append(node('h2', '', 'Model servers'), add);
  const list = node('div', 'fh-list');
  list.append(node('p', 'fh-empty', 'Loading servers…'));
  group.append(bar, list);
  overview.append(intro, provider, group, status);
  wrap.append(overview, editor);
  root.replaceChildren(wrap);

  let active = true;
  let doc;
  const editButtons = new Map();
  const errorText = e => String(e?.message || e);

  async function loadProvider() {
    count.textContent = 'Loading…';
    catalog.replaceChildren(node('span', 'fh-caption', 'Loading models…'));
    try {
      const labels = await invoke('nativeModels');
      if (!active) return;
      count.textContent = modelCount(labels.length);
      catalog.replaceChildren(labels.length ? modelList(labels) : node('p', 'fh-caption', 'No models returned. Check the provider in FreeHand.'));
    } catch (e) {
      if (!active) return;
      count.textContent = 'Unavailable';
      catalog.replaceChildren(node('p', 'fh-message', errorText(e)), button('Retry', loadProvider));
    }
  }

  async function loadServers() {
    add.disabled = true;
    try {
      const next = await invoke('list');
      if (!active) return;
      doc = next;
      add.disabled = false;
      editButtons.clear();
      list.replaceChildren();
      if (!doc.servers.length) {
        provider.open = true;
        const empty = node('div', 'fh-empty');
        empty.append(node('strong', '', 'No model servers yet'), node('p', 'fh-muted', 'Add an OpenAI-compatible server to use its models here.'));
        list.append(empty);
      }
      for (const server of doc.servers) {
        const row = node('article', 'fh-row');
        const tile = node('span', 'fh-tile');
        tile.append(icon('server'));
        const info = node('div', 'fh-stack');
        info.append(node('h3', '', server.name), node('p', 'fh-address', server.url));
        const labels = server.models.map(m => m.label);
        if (labels.length > 3) {
          const more = node('details', 'fh-more');
          more.append(node('summary', '', modelCount(labels.length)), modelList(labels));
          info.append(more);
        } else if (labels.length) {
          info.append(modelList(labels));
        }
        const change = button('Edit', () => edit(server), 'fh-quiet', 'edit');
        change.setAttribute('aria-label', 'Edit ' + server.name);
        editButtons.set(server.id, change);
        row.append(tile, info, change);
        list.append(row);
      }
    } catch (e) {
      if (!active) return;
      doc = undefined;
      const failure = node('div', 'fh-empty');
      failure.append(node('p', 'fh-message', errorText(e)), button('Retry loading servers', loadServers));
      list.replaceChildren(failure);
    }
  }

  function edit(server) {
    const form = node('form');
    form.noValidate = true;
    const showOverview = () => {
      editor.replaceChildren();
      overview.hidden = false;
      (editButtons.get(server?.id) || add).focus();
    };
    const back = button('Connections', showOverview, 'fh-back', 'back');
    const heading = node('header', 'fh-heading');
    heading.append(node('h1', '', server ? 'Edit server' : 'Add server'),
      node('p', 'fh-muted', server ? 'Save your changes to refresh the model catalog.' : 'Connect an OpenAI-compatible endpoint to FreeHand.'));
    const fields = node('div', 'fh-fields');
    const field = (label, type, value, placeholder, hint) => {
      const block = node('div', 'fh-field');
      const input = node('input');
      input.type = type;
      input.value = value || '';
      input.placeholder = placeholder;
      input.autocomplete = type === 'password' ? 'new-password' : 'off';
      input.spellcheck = false;
      const caption = node('label', '', label);
      caption.append(input);
      block.append(caption);
      if (hint) {
        const help = node('p', 'fh-caption', hint);
        help.id = 'fh-hint-' + type;
        input.setAttribute('aria-describedby', help.id);
        block.append(help);
      }
      fields.append(block);
      return input;
    };
    const name = field('Server name', 'text', server?.name, 'e.g. Home server');
    name.required = true;
    name.maxLength = 80;
    const url = field('API base URL', 'url', server?.url, 'http://localhost:8000/v1',
      server ? 'To use a different address, add a new server.' : 'Use an address reachable from the FreeHand runtime.');
    url.required = true;
    url.readOnly = Boolean(server);
    const key = field('API key', 'password', '', '', server?.hasKey
      ? 'A key is saved. Leave this field blank to keep it.'
      : 'Optional. Enter a key if the server requires one.');
    const advanced = node('details', 'fh-advanced');
    const advancedToggle = node('summary');
    advancedToggle.append(icon('chevron'), 'Advanced settings');
    const label = node('label', '', 'Default reasoning level');
    const effort = node('select');
    for (const [value, text] of [['', 'FreeHand default'], ['none', 'None'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['xhigh', 'XHigh'], ['max', 'Max']]) {
      const opt = node('option', '', text);
      opt.value = value;
      effort.append(opt);
    }
    effort.value = server?.effort || '';
    label.append(effort);
    const effortHint = node('p', 'fh-caption', 'A new chat can override this default if the model supports another level.');
    effortHint.id = 'fh-effort-help';
    effort.setAttribute('aria-describedby', effortHint.id);
    advanced.append(advancedToggle, label, effortHint);
    fields.append(advanced);

    const feedback = node('div', 'fh-status');
    feedback.setAttribute('role', 'status');
    const preview = node('div', 'fh-preview');
    const actions = node('div', 'fh-actions');
    const request = () => ({ ...(server ? {id:server.id} : {}), revision:doc.revision,
      name:name.value.trim(), url:url.value.trim(), key:key.value, effort:effort.value });
    const invalidate = e => {
      e.target.removeAttribute('aria-invalid');
      preview.replaceChildren();
      notice(feedback);
    };
    form.addEventListener('input', invalidate);

    function validate(saving) {
      let invalid, message;
      if (saving && !name.value.trim()) {
        invalid = name; message = 'Enter a server name.';
      } else if (!url.value.trim() || !url.validity.valid) {
        invalid = url; message = 'Enter a full API base URL, including http:// or https://.';
      }
      if (invalid) {
        invalid.setAttribute('aria-invalid', 'true');
        notice(feedback, message, 'error');
        invalid.focus();
        return false;
      }
      return true;
    }

    let busy = false;
    async function perform(message, operation) {
      if (busy) return;
      busy = true;
      const controls = Array.from(form.querySelectorAll('button,input,select'));
      const focused = form.getRootNode().activeElement;
      controls.forEach(el => { el.disabled = true; });
      notice(feedback, message);
      preview.replaceChildren();
      try { await operation(); }
      catch (e) { if (active) notice(feedback, errorText(e), 'error'); }
      finally {
        busy = false;
        controls.forEach(el => { el.disabled = false; });
        if (active && editor.contains(focused) && !form.contains(form.getRootNode().activeElement)) focused.focus();
      }
    }
    async function finish(message) {
      if (!active) return;
      key.value = '';
      await loadServers();
      if (!active) return;
      showOverview();
      notice(status, message, 'success');
      if (!doc) list.querySelector('button')?.focus();
    }
    const test = button('Test connection', () => {
      if (!validate(false)) return;
      perform('Checking the model catalog…', async () => {
        const result = await invoke('discover', request());
        if (!active) return;
        notice(feedback, 'Connected · ' + modelCount(result.models.length), 'success');
        preview.append(modelList(result.models.map(m => m.label)));
      });
    });
    const save = node('button', 'fh-primary', 'Save server');
    save.type = 'submit';
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!validate(true)) return;
      perform('Checking and saving the server…', async () => {
        const result = await invoke('save', request());
        await finish(result.visible ? 'Server saved. Its models are available in new FreeHand chats.'
          : 'Server saved. Refresh the FreeHand model catalog in agent settings.');
      });
    });
    actions.append(save, test, button('Cancel', showOverview));
    form.append(back, heading, fields, feedback, preview, actions);

    if (server) {
      const removal = node('div', 'fh-removal');
      const confirm = node('div', 'fh-confirm');
      confirm.hidden = true;
      const remove = button('Remove server', () => {
        confirm.hidden = false;
        remove.hidden = true;
        keep.focus();
      }, 'fh-danger');
      const keep = button('Keep server', () => {
        confirm.hidden = true;
        remove.hidden = false;
        remove.focus();
      });
      const confirmRemove = button('Confirm removal', () => perform('Removing the server…', async () => {
        await invoke('remove', {id:server.id, revision:doc.revision});
        await finish('Server removed from the model catalog.');
      }), 'fh-danger');
      const choices = node('div', 'fh-choices');
      choices.append(keep, confirmRemove);
      confirm.append(node('strong', '', 'Remove ' + server.name + '?'),
        node('p', 'fh-muted', 'New chats will no longer list these models. Existing sessions keep their FreeHand credentials.'), choices);
      removal.append(remove, confirm);
      form.append(removal);
    }
    notice(status);
    overview.hidden = true;
    editor.replaceChildren(form);
    name.focus();
  }

  loadProvider();
  loadServers();
  return () => { active = false; wrap.remove(); };
}
