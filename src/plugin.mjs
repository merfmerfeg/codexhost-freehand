import { Readable, Writable } from 'node:stream';
import { ClientSideConnection, ndJsonStream } from '@agentclientprotocol/sdk';
import { Transcript } from './history.mjs';
import { parseModels, runtime } from './runtime.mjs';
import { credentialName, localModels, localRoute, readConnections, settingsDir } from './connections.mjs';
import { nativeThinking, startLocalAcp } from './native-tools.mjs';
import { knownEfforts, localRequestFields, localThinking, thinkingOptions } from './thinking.mjs';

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

  async initialize(input, cwd, distro, thinkingOptionId) {
    const init = await this.acp.initialize({ protocolVersion: 1, clientCapabilities: {},
      clientInfo: { name: 'codexhost-freehand', version: '0.4.0' } });
    if (init.protocolVersion !== 1) throw new Error('FreeHand requires a different ACP version.');
    const resume = input.kind === 'resume';
    const params = { cwd, mcpServers: [] };
    this.sessionId = resume ? input.nativeRef.nativeSessionId : (await this.acp.newSession(params)).sessionId;
    this.history = new Transcript(this.sessionId, event => this.outputs.push({ kind: 'event', event }));
    const model = resume ? input.nativeRef.locator?.model : input.model;
    const locator = { cwd, ...(distro && { distro }), ...(model && { model }),
      ...(thinkingOptionId && { thinkingOptionId }) };
    this.initialState = {
      nativeRef: resume ? input.nativeRef : { harnessId, formatVersion: 1, nativeSessionId: this.sessionId, locator },
      ...(model && { effectiveModel: model }),
      ...(thinkingOptionId && { effectiveThinkingOptionId: thinkingOptionId }),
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
    if (command.type === 'thinking.select') {
      return command.thinkingOptionId === this.initialState.effectiveThinkingOptionId
        ? ok({ completed: true }) : fail('unsupported', 'Choose the reasoning level when starting a new FreeHand chat.');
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
      const parsed = parseModels(await runner.command(['models']));
      // Older CLIs may list models without exposing a reasoning catalog.
      const metadata = await nativeThinking(runner, parsed.models.map(m => m.ref.id)).catch(() => null);
      const models = parsed.models.map(model => ({ ...model,
        supportedThinkingOptionIds: knownEfforts(metadata?.models[model.ref.id]) }));
      const defaultModel = models.find(m => m.ref.id === metadata?.defaultModel)?.ref;
      lastCatalog = { models, thinkingOptions: thinkingOptions(models), ...(defaultModel && { defaultModel }) };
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
          const combined = [...models.models, ...local];
          models = { ...models, models: combined, thinkingOptions: thinkingOptions(combined) };
        }
        return { status: 'ready', catalog: models, capabilities: {
          ...capabilities, configuration: { ...capabilities.configuration, selectModel: true, selectThinkingOption: true },
        } };
      } catch (error) {
        return { status: 'unavailable', error: { code: 'unavailable', message: describe(error), retryable: true } };
      }
    },
    async open(input) {
      if (input.prewarm) return fail('unsupported', 'FreeHand starts when a chat is opened.');
      if (!['create', 'resume'].includes(input.kind)) return fail('unsupported', 'FreeHand supports create and resume.');
      if (input.model?.serviceTier || input.baseInstructions) {
        return fail('unsupported', 'FreeHand uses its native tier and instructions.');
      }
      let session;
      try {
        const saved = input.kind === 'resume' ? input.nativeRef.locator : undefined;
        const runner = await runtime(environment, platform, saved?.distro);
        const cwd = await runner.workingDirectory(input.cwd);
        if (saved?.cwd && saved.cwd !== cwd) return fail('invalidRequest', 'Open this FreeHand session in its original directory.');
        const args = [];
        let child;
        let effort = input.thinkingOptionId;
        if (input.kind === 'resume') {
          if (effort && effort !== saved?.thinkingOptionId) return fail('unsupported', 'FreeHand resumes with the original reasoning mode.');
          effort = saved?.thinkingOptionId;
        } else if (input.model?.id.startsWith('fh-local/')) {
          const { servers } = await readConnections(settingsDir(environment));
          const { server, model } = localRoute(servers, input.model.id);
          const choices = localThinking(server, server.models.find(m => m.id === model));
          if (effort && !choices.includes(effort)) return fail('invalidRequest', 'This reasoning mode is unavailable for the selected model.');
          if (!effort && server.effort) effort = choices[0];
          const slot = credentialName(server.id);
          if (effort) {
            const overrides = { provider: 'openai-chat', api_base: server.url, api_key_env: slot, model };
            if (effort !== 'thinking' && effort !== 'direct') overrides.reasoning_effort = effort;
            child = startLocalAcp(runner, input.cwd, overrides, localRequestFields(model, effort));
          } else args.push('--provider', 'openai-chat', '--api-base', server.url, '--api-key-env', slot, '--model', model);
        } else {
          if (input.model) args.push('--model', input.model.id);
          if (effort) {
            const native = await catalog(false);
            const id = input.model?.id || native.defaultModel?.id;
            const selected = native.models.find(m => m.ref.id === id);
            if (!selected?.supportedThinkingOptionIds.includes(effort)) return fail('invalidRequest', 'FreeHand does not offer this reasoning level for the selected model.');
            args.push('--effort', effort);
          }
        }
        child ??= runner.start([...args, 'acp'], input.cwd);
        session = new FreeHandSession(child, () => sessions.delete(session));
        sessions.add(session);
        await within(session.initialize(input, cwd, runner.distro, effort), 60000, 'FreeHand session initialization timed out.');
        return ok(session);
      } catch (error) {
        await session?.close();
        return fail('unavailable', describe(error), true);
      }
    },
    async close() { await Promise.all([...sessions].map(session => session.close())); },
  };
}
