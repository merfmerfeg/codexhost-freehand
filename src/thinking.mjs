const labels = new Map([
  ['none', 'None'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'],
  ['xhigh', 'XHigh'], ['max', 'Max'], ['direct', 'Direct'], ['thinking', 'Thinking'],
]);

export function thinkingOptions(models) {
  const ids = new Set(models.flatMap(model => model.supportedThinkingOptionIds || []));
  return [...labels].filter(([id]) => ids.has(id)).map(([id, label]) => ({ id, label }));
}

export function knownEfforts(levels = []) {
  return levels.filter(id => labels.has(id) && id !== 'direct' && id !== 'thinking');
}

function templateFamily(id) {
  const slug = id.toLowerCase().split('/').at(-1);
  if (/^(?:ternary-)?bonsai-2\.5-27b(?:$|[-:@])/.test(slug)) return 'bonsai';
  if (/^gemma-4-12b-it(?:$|[-:@])/.test(slug)) return 'gemma';
}

export function localThinking(server, model) {
  const family = templateFamily(model.id);
  let options = knownEfforts(model.efforts ?? (server.effort ? [server.effort] : []));
  if (family === 'bonsai') options = ['xhigh', 'medium'];
  if (family === 'gemma') options = ['direct', 'thinking'];
  const preferred = family === 'gemma' && server.effort
    ? (server.effort === 'none' ? 'direct' : 'thinking') : server.effort;
  return options.includes(preferred) ? [preferred, ...options.filter(id => id !== preferred)] : options;
}

export function localRequestFields(model, choice) {
  switch (templateFamily(model)) {
    case 'bonsai': return { chat_template_kwargs: { reasoning_effort: choice } };
    case 'gemma': return { chat_template_kwargs: { enable_thinking: choice === 'thinking' } };
    default: return { reasoning_effort: choice };
  }
}
