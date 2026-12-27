import { randomUUID } from 'node:crypto';
import { required, json, save, append, lines } from './storage.mjs';
import { graph, saveGraph, rejectSecrets } from './memory.mjs';
import { stages } from './tasks.mjs';

export function decision(action, id, options) {
  const file = '.flow/decisions.json';
  const requests = json(file, '[]');
  const data = graph();
  const accepted = item => data.nodes.some(node => node.id === item.id);
  if (action === 'list') {
    return requests.map(item => ({ ...item, accepted: accepted(item) }));
  }
  if (action === 'request') {
    const item = { id: 'decision-' + randomUUID(), title: required(options.title, '--title'),
      question: required(options.question, '--question'), options: required(options.options, '--options'),
      answers: [] };
    rejectSecrets(item);
    requests.push(item);
    save(file, requests);
    return item;
  }
  const item = requests.find(request => request.id === id);
  if (!item) throw Error('Unknown decision ' + id);
  if (accepted(item)) throw Error('Decision already accepted');
  if (action === 'answer') {
    const answer = { by: required(options.by, '--by'), text: required(options.text, '--text') };
    rejectSecrets(answer);
    item.answers.push(answer);
    save(file, requests);
    return answer;
  }
  if (!item.answers.length) throw Error('Decision needs an answer');
  const reason = required(options.reason, '--reason');
  const node = { id, type: 'decision', title: item.title, status: 'active', supersededBy: null,
    body: [item.question, item.options, ...item.answers.map(answer => answer.by + ' — ' + answer.text), reason].join('\n'),
    source: 'Advice from ' + item.answers.map(answer => answer.by).join(', ') };
  data.nodes.push(node);
  saveGraph(data);
  return node;
}

export function evidence(action, options, id) {
  const file = 'evidence/runs.jsonl';
  if (action === 'report') {
    const runs = [];
    const originals = new Map();
    for (const entry of lines(file)) {
      if (entry.corrects) {
        const original = originals.get(entry.corrects);
        if (!original) throw Error('Missing original evidence ' + entry.corrects);
        Object.assign(original, entry.changes);
      } else {
        runs.push(entry);
        originals.set(entry.id ?? entry.timestamp, entry);
      }
    }
    const rows = stages.map(stage => {
      const entries = runs.filter(run => run.stage === stage);
      const models = new Set(entries.map(run => [run.model, run.effort].filter(Boolean).join(' / ') || 'Unknown'));
      return { stage, count: entries.length, models: [...models] };
    });
    return { rows, missing: rows.filter(row => !row.count).map(row => row.stage) };
  }
  rejectSecrets(options);
  const value = key => options[key] === 'null' ? null : options[key] ?? null;
  const model = value('model')?.trim() ?? null;
  if (model !== null && (!model || /^(?:gpt(?:[- ]?\d+(?:\.\d+)?[a-z]?)?|o\d+)$/i.test(model))) {
    throw Error('Use an exact model ID, not a family name');
  }
  const tokens = value('tokens') === null ? null : Number(options.tokens);
  if (tokens !== null && (!Number.isSafeInteger(tokens) || tokens < 0)) throw Error('Invalid token count');
  const timestamp = new Date().toISOString();
  if (action === 'correct') {
    const target = required(id, 'original evidence ID or timestamp');
    const matches = lines(file).filter(row => !row.corrects && (row.id ?? row.timestamp) === target);
    if (matches.length !== 1) throw Error('Expected one original evidence entry');
    const changes = {};
    if (options.model !== undefined) changes.model = required(model, '--model');
    if (options.effort !== undefined) changes.effort = required(value('effort'), '--effort');
    if (options['session-id'] !== undefined) changes.sessionId = required(value('session-id'), '--session-id');
    if (tokens !== null) changes.tokens = tokens;
    if (options['run-reason'] !== undefined) changes.reason = required(value('run-reason'), '--run-reason');
    if (!Object.keys(changes).length) throw Error('Missing correction fields');
    const correction = { timestamp, corrects: target, reason: required(options.reason, '--reason'), changes };
    append(file, correction);
    return correction;
  }
  const task = json('tasks/tasks.json').find(item => item.id === options.task);
  if (!task) throw Error('Unknown evidence task');
  if (options.stage && options.stage !== task.stage) throw Error('Stage does not match task');
  const run = { id: randomUUID(), timestamp, stage: task.stage, task: task.id,
    model, effort: value('effort'), reason: required(value('reason'), '--reason'),
    capabilities: value('capabilities')?.split(',').map(item => item.trim()) ?? null,
    result: value('result'), sessionId: value('session-id') ?? value('session'), tokens };
  append(file, run);
  return run;
}

export function report({ rows, missing }) {
  return ['| Stage | Runs | Model / effort |', '| --- | ---: | --- |',
    ...rows.map(row => '| ' + row.stage + ' | ' + row.count + ' | ' + row.models.join(', ').replaceAll('|', '\\|') + ' |'),
    '', 'Stages with no evidence — ' + (missing.join(', ') || 'None')].join('\n');
}
