import { Readable, Writable } from 'node:stream';
import { ClientSideConnection, ndJsonStream } from '@agentclientprotocol/sdk';
import { Transcript } from './history.mjs';
import { parseModels, runtime } from './runtime.mjs';
import { credentialName, localModels, localRoute, readConnections, settingsDir } from './connections.mjs';

const harnessId = 'freehand';
const capabilities = {
  configuration: { selectModel: false, selectThinkingOption: false, selectPermissionMode: false },
  history: { fork: false, forkAcrossCwd: false, rollbackLastTurn: false },
};
const ok = value => ({ ok: true, value });
const fail = (code, message, retryable = false) => ({ ok: false, error: { code, message, retryable } });

function describe(error) {
  if (/authentication required|sign in|freehand login/i.test(error?.message)) {
    return 'FreeHand needs a login in the selected runtime.';
  }
  // execFile errors contain the complete command and stderr. Do not publish them.
  if (error?.cmd) return 'FreeHand could not run the command. Check the executable, provider and sign-in in the selected runtime.';
  return String(error?.message || 'FreeHand disconnected.')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 500);
}

async function within(promise, ms, message) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
      timer.unref();
    })]);
  } finally { clearTimeout(timer); }
}

class FreeHandSession {
  harnessId = harnessId;
  capabilities = capabilities;
  initialUsage = null;
  outputs = new Readable({ objectMode: true, read() {} });

  constructor(child, onClose) {
    this.child = child;
    this.onClose = onClose;
    this.exited = new Promise(resolve => {
      child.once('close', resolve);
      child.once('error', resolve);
    });
    child.stdin.on('error', () => {});
    const stream = ndJsonStream(Writable.toWeb(child.stdin), Readable.toWeb(child.stdout));
    // Project notifications in wire order. A prompt/load response can otherwise
    // settle before the SDK dispatches the last queued notification.
    const readable = stream.readable.pipeThrough(new TransformStream({
      transform: (frame, controller) => {
        if (frame.method === 'session/update' && frame.id === undefined) {
          const notice = frame.params;
          if (this.history && notice?.sessionId === this.sessionId && notice.update) {
            this.history.update(notice.update, this.replaying);
          }
        } else controller.enqueue(frame);
      },
    }));
    this.acp = new ClientSideConnection(() => ({
      sessionUpdate: async () => {},
      requestPermission: async () => ({ outcome: { outcome: 'cancelled' } }),
    }), { readable, writable: stream.writable });
  }

  async initialize(input, cwd, distro) {
    const init = await this.acp.initialize({ protocolVersion: 1, clientCapabilities: {},
      clientInfo: { name: 'codexhost-freehand', version: '0.2.0' } });
    if (init.protocolVersion !== 1) throw new Error('FreeHand requires a different ACP version.');
    const resume = input.kind === 'resume';
    const params = { cwd, mcpServers: [] };
    this.sessionId = resume ? input.nativeRef.nativeSessionId : (await this.acp.newSession(params)).sessionId;
    this.history = new Transcript(this.sessionId, event => this.outputs.push({ kind: 'event', event }));
    const model = resume ? input.nativeRef.locator?.model : input.model;
    const locator = { cwd, ...(distro && { distro }), ...(model && { model }) };
    this.initialState = {
      nativeRef: resume ? input.nativeRef : { harnessId, formatVersion: 1, nativeSessionId: this.sessionId, locator },
      ...(model && { effectiveModel: model }),
    };
    if (resume) {
      this.replaying = true;
      try { await this.acp.loadSession({ ...params, sessionId: this.sessionId }); }
      finally { this.replaying = false; }
      this.history.finish({ status: 'unknown', reason: 'FreeHand replay omits the turn stop reason.' });
    }
  }

  async execute(command) {
    if (this.closing) return fail('processExited', 'The FreeHand session is closed.', true);
    if (command.type === 'model.select' && command.model.id === this.initialState.effectiveModel?.id) {
      return ok({ completed: true });
    }
    if (command.type === 'turn.cancel') {
      if (!this.active || command.turnId !== this.active) return fail('invalidState', 'The specified turn is not running.');
      try {
        await this.acp.cancel({ sessionId: this.sessionId });
        return ok({ cancellationRequested: true });
      } catch (error) { return fail('processExited', describe(error), true); }
    }
    if (command.type !== 'turn.start') return fail('unsupported', 'Choose the model when opening a new FreeHand chat.');
    if (this.active) return fail('sessionBusy', 'FreeHand is working on another turn.');
    if (!command.input?.length || command.input.some(part => part.type !== 'text')) {
      return fail('unsupported', 'This adapter accepts text prompts.');
    }
    this.active = command.turnId;
    this.history.start(command.input, command.turnId);
    this.history.event({ type: 'turn.started' });
    this.pending = this.prompt(command.input);
    return ok({ turnId: command.turnId });
  }

  async prompt(input) {
    let outcome;
    try {
      const response = await this.acp.prompt({ sessionId: this.sessionId, prompt: input });
      if (response.stopReason === 'end_turn') outcome = { status: 'succeeded' };
      else if (response.stopReason === 'cancelled') outcome = { status: 'cancelled' };
      else outcome = { status: 'failed', error: { code: 'nativeFailure',
        message: 'FreeHand stopped: ' + response.stopReason, retryable: false } };
    } catch (error) {
      outcome = { status: 'failed', error: { code: 'nativeFailure', message: describe(error), retryable: false } };
    }
    this.history.finish(outcome);
    this.active = null;
  }

  async readSnapshot() {
    return ok({ turns: structuredClone(this.history.turns), state: this.initialState });
  }

  close() {
    this.closing ??= this.shutdown();
    return this.closing;
  }

  async shutdown() {
    this.child.stdin.end();
    try { await within(this.exited, 5000, 'FreeHand shutdown timed out.'); }
    catch { this.child.kill(); }
    await this.pending;
    this.outputs.push(null);
    this.onClose();
  }
}

export function createHarnessAdapter({ environment = process.env, platform = process.platform } = {}) {
  const sessions = new Set();
  let listing;
  let lastCatalog;
  let expires = 0;

  async function catalog(refresh) {
    if (!refresh && lastCatalog && Date.now() < expires) return lastCatalog;
    listing ??= (async () => {
      const runner = await runtime(environment, platform);
      lastCatalog = parseModels(await runner.command(['models']));
      expires = Date.now() + 60000;
      return lastCatalog;
    })().finally(() => { listing = undefined; });
    return listing;
  }
  return {
    harnessId,
    async inspect(input = {}) {
      try {
        let models;
        if (input.purpose === 'availability' && !lastCatalog) {
          const runner = await runtime(environment, platform);
          await runner.command(['--version']);
          models = { models: [], thinkingOptions: [] };
        } else {
          const { servers } = await readConnections(settingsDir(environment));
          const local = localModels(servers);
          try { models = await catalog(input.refresh); }
          catch (error) {
            if (!local.length) throw error;
            models = { models: [], thinkingOptions: [] };
          }
          models = { ...models, models: [...models.models, ...local] };
        }
        return { status: 'ready', catalog: models, capabilities: {
          ...capabilities, configuration: { ...capabilities.configuration, selectModel: true },
        } };
      } catch (error) {
        return { status: 'unavailable', error: { code: 'unavailable', message: describe(error), retryable: true } };
      }
    },
    async open(input) {
      if (input.prewarm) return fail('unsupported', 'FreeHand starts when a chat is opened.');
      if (!['create', 'resume'].includes(input.kind)) return fail('unsupported', 'FreeHand supports create and resume.');
      if (input.model?.serviceTier || input.thinkingOptionId || input.baseInstructions) {
        return fail('unsupported', 'FreeHand uses its native effort, tier and instructions in this version.');
      }
      let session;
      try {
        const saved = input.kind === 'resume' ? input.nativeRef.locator : undefined;
        const runner = await runtime(environment, platform, saved?.distro);
        const cwd = await runner.workingDirectory(input.cwd);
        if (saved?.cwd && saved.cwd !== cwd) return fail('invalidRequest', 'Open this FreeHand session in its original directory.');
        const args = [];
        if (input.kind === 'create' && input.model) {
          const local = input.model.id.startsWith('fh-local/')
            ? localRoute((await readConnections(settingsDir(environment))).servers, input.model.id) : null;
          if (local) {
            args.push('--provider', 'openai-chat', '--api-base', local.server.url,
              '--api-key-env', credentialName(local.server.id), '--model', local.model);
            if (local.server.effort) args.push('--effort', local.server.effort);
          } else args.push('--model', input.model.id);
        }
        const child = runner.start([...args, 'acp'], input.cwd);
        session = new FreeHandSession(child, () => sessions.delete(session));
        sessions.add(session);
        await within(session.initialize(input, cwd, runner.distro), 60000, 'FreeHand session initialization timed out.');
        return ok(session);
      } catch (error) {
        await session?.close();
        return fail('unavailable', describe(error), true);
      }
    },
    async close() { await Promise.all([...sessions].map(session => session.close())); },
  };
}
