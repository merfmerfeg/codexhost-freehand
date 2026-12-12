import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Transcript } from '../src/history.mjs';
import { parseModels } from '../src/runtime.mjs';

test('model labels, bare IDs and repeated rows from the CLI', () => {
  const { models } = parseModels('id-a  (Friendly A)\r\nid-b\nid-b\n');
  assert.deepEqual(models, [
    { ref: { id: 'id-a' }, label: 'Friendly A' },
    { ref: { id: 'id-b' }, label: 'id-b' },
  ]);
  assert.throws(() => parseModels(''));
});

test('cumulative tool output streams once and the final result can replace it', () => {
  const events = [];
  const t = new Transcript('session', e => events.push(e));
  t.start([{ type: 'text', text: 'run the check' }], 'turn');
  t.update({ sessionUpdate: 'tool_call', toolCallId: 'tool', rawInput: { command: 'echo example' } });
  const output = (text, status) => t.update({ sessionUpdate: 'tool_call_update',
    toolCallId: 'tool', status, content: [{ type: 'content', content: { type: 'text', text } }] });
  output('ex', 'in_progress');
  output('example', 'in_progress');
  output('example', 'in_progress');
  output('final result', 'completed');
  t.finish({ status: 'succeeded' });
  assert.deepEqual(events.filter(e => e.type === 'item.updated').map(e => e.update.text), ['ex','ample']);
  assert.equal(t.turns[0].items[0].item.output, 'final result');
  assert.equal(t.turns[0].items[0].item.command, 'echo example');
});

test('native replay restores turn boundaries without emitting a new live turn', () => {
  const t = new Transcript('session', () => assert.fail('Unexpected live event'));
  const replay = (sessionUpdate, text) => t.update({sessionUpdate, content: { type: 'text', text }}, true);
  replay('user_message_chunk', 'one'); replay('agent_message_chunk', 'a');
  replay('agent_message_chunk', 'b'); replay('user_message_chunk', 'two');
  replay('agent_message_chunk', 'c');
  t.finish({status: 'unknown', reason: 'replay'});
  assert.deepEqual(t.turns.map(turn => turn.input[0].text), ['one', 'two']);
  assert.deepEqual(t.turns.map(turn => turn.items[0].item.text), ['ab', 'c']);
  assert.deepEqual(t.turns.map(turn => turn.nativeTurnRef.nativeTurnKey), ['1', '2']);
});
