// FreeHand emits one user text block per historical prompt. Its tool output updates
// contain the entire output so far, including a final replacement on completion.
export class Transcript {
  constructor(nativeId, emit = () => {}) {
    this.nativeId = nativeId;
    this.emit = emit;
    this.turns = [];
    this.current = null;
  }

  start(input, turnId) {
    const nativeTurnRef = {
      harnessId: 'freehand', nativeSessionId: this.nativeId,
      nativeTurnKey: String(this.turns.length + 1), formatVersion: 1,
    };
    this.current = { nativeTurnRef, input, items: [] };
    this.turnId = turnId;
    this.text = null;
    this.tools = new Map();
    this.sequence = 0;
  }

  event(event) {
    if (this.turnId) this.emit({ ...event, turnId: this.turnId });
  }

  itemId() {
    return this.nativeId + '/' + this.current.nativeTurnRef.nativeTurnKey + '/' + (++this.sequence);
  }

  begin(item) {
    this.event({ type: 'item.started', item: { ...item } });
    return item;
  }

  complete(item, outcome = { status: 'succeeded' }) {
    const snapshot = { item: { ...item }, outcome };
    this.current.items.push(snapshot);
    this.event({ type: 'item.completed', snapshot });
  }

  flushText() {
    if (this.text) this.complete(this.text);
    this.text = null;
  }

  update(update, replay = false) {
    const kind = update.sessionUpdate;
    if (kind === 'user_message_chunk' && replay && update.content?.type === 'text') {
      this.finish({ status: 'unknown', reason: 'FreeHand replay omits the turn stop reason.' });
      this.start([{ type: 'text', text: update.content.text }]);
      return;
    }
    if (!this.current) return;
    if (kind === 'agent_message_chunk' && update.content?.type === 'text') {
      if (!this.text) this.text = this.begin({ type: 'agentMessage', itemId: this.itemId(), text: '' });
      this.text.text += update.content.text;
      this.event({ type: 'item.updated', itemId: this.text.itemId,
        update: { type: 'text.append', text: update.content.text } });
      return;
    }
    if (kind === 'tool_call') {
      this.flushText();
      const command = update.rawInput?.command ?? update.rawInput?.cmd ?? update.title;
      const item = this.begin({ type: 'commandExecution', itemId: this.itemId(),
        command: String(command || 'bash'), output: '' });
      this.tools.set(update.toolCallId, item);
      return;
    }
    if (kind !== 'tool_call_update') return;
    const item = this.tools.get(update.toolCallId);
    if (!item) return;
    if (Array.isArray(update.content)) {
      const output = update.content.filter(part => part.content?.type === 'text')
        .map(part => part.content.text).join('\n');
      if (output.startsWith(item.output) && output.length > item.output.length) {
        this.event({ type: 'item.updated', itemId: item.itemId,
          update: { type: 'output.append', text: output.slice(item.output.length) } });
      }
      item.output = output;
    }
    if (update.status === 'completed' || update.status === 'failed') {
      const outcome = update.status === 'completed' ? { status: 'succeeded' } :
        { status: 'failed', error: { code: 'nativeFailure', message: 'FreeHand command failed.', retryable: false } };
      this.complete(item, outcome);
      this.tools.delete(update.toolCallId);
    }
  }

  finish(outcome) {
    if (!this.current) return;
    this.flushText();
    for (const item of this.tools.values()) this.complete(item, { status: 'cancelled' });
    this.turns.push({ ...this.current, outcome });
    this.event({ type: 'turn.completed', nativeTurnRef: this.current.nativeTurnRef, outcome });
    this.current = null;
    this.turnId = null;
  }
}
