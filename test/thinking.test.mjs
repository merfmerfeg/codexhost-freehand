import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localThinking, localRequestFields, thinkingOptions } from '../src/thinking.mjs';

test('Bonsai efforts and Gemma modes use their respective template parameters', () => {
  const bonsai = { id: 'prism-ml/Ternary-Bonsai-2.5-27B-GGUF' };
  const gemma = { id: 'gemma-4-12b-it' };
  assert.deepEqual(localThinking({ effort: 'medium' }, bonsai), ['medium', 'xhigh']);
  assert.deepEqual(localRequestFields(bonsai.id, 'medium'), { chat_template_kwargs: { reasoning_effort: 'medium' } });
  assert.deepEqual(localThinking({}, gemma), ['direct', 'thinking']);
  for (const [mode, enabled] of [['thinking', true], ['direct', false]]) {
    assert.deepEqual(localRequestFields(gemma.id, mode), { chat_template_kwargs: { enable_thinking: enabled } });
  }
});

test('other servers expose published levels or the configured effort', () => {
  assert.deepEqual(localThinking({}, { id: 'unknown' }), []);
  assert.deepEqual(localThinking({ effort: 'low' }, { id: 'a' }), ['low']);
  assert.deepEqual(localThinking({ effort: 'low' }, { id: 'a', efforts: [] }), []);
  assert.deepEqual(localThinking({ effort: 'high' }, { id: 'a', efforts: ['low','high'] }), ['high','low']);
  assert.deepEqual(localRequestFields('a', 'low'), { reasoning_effort: 'low' });
  assert.deepEqual(thinkingOptions([{ supportedThinkingOptionIds: ['low', 'high'] }, { supportedThinkingOptionIds: ['high'] }]),
    [{ id: 'low', label: 'Low' }, { id: 'high', label: 'High' }]);
});
