import { randomUUID } from 'node:crypto';
import { append, identifier, json, lines, required, save } from './storage.mjs';

const graphFile = 'memory/graph.json';
const types = ['decision', 'fact', 'constraint', 'risk', 'component', 'source'];
const relations = ['supports', 'depends_on', 'relates_to', 'constrains', 'supersedes', 'derived_from'];

export function rejectSecrets(value) {
  const text = JSON.stringify(value);
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AKIA|ASIA|AIza)[\w-]{12,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+|\bBearer\s+[\w.+/-]{8,}|\b(?:api[_ -]?key|access[_ -]?token|token|password|secret)\\?["']?\s*[:=]\s*\\?["']?[\w.+/-]{8,}/i.test(text)) {
    throw Error('Possible secret in memory');
  }
}

export function validate(graph) {
  rejectSecrets(graph);
  const ids = new Set();
  for (const node of graph.nodes) {
    if (ids.has(identifier(node.id))) throw Error('Duplicate node ' + node.id);
    ids.add(node.id);
    if (!types.includes(node.type)) throw Error('Unknown node type ' + node.type);
    for (const key of ['title', 'body', 'source', 'status']) required(node[key], key);
  }
  for (const node of graph.nodes) {
    if (node.supersededBy !== null && !ids.has(node.supersededBy)) throw Error('Dangling supersededBy');
  }
  for (const edge of graph.edges) {
    if (!relations.includes(edge.type)) throw Error('Unknown edge type ' + edge.type);
    if (!ids.has(edge.from) || !ids.has(edge.to)) throw Error('Dangling edge');
  }
  return graph;
}

export const graph = () => validate(json(graphFile));
export const saveGraph = data => save(graphFile, validate(data));

function shortTerm(task) {
  const records = lines('.flow/memory/' + identifier(task) + '.jsonl');
  rejectSecrets(records);
  return records.filter(item => item.expiresAt > Date.now());
}

export function memory(command, id, options) {
  const data = graph();
  if (command === 'risk') {
    const risk = data.nodes.find(node => node.id === id && node.type === 'risk' && node.status === 'open');
    if (!risk) throw Error('Unknown open risk ' + id);
    risk.body = required(options.body, '--body');
    risk.source = required(options.source, '--source');
    saveGraph(data);
    return risk;
  }
  if (command === 'recall') {
    const query = required(id, 'query').toLowerCase();
    const matches = item => JSON.stringify(item).toLowerCase().includes(query);
    const longTerm = data.nodes.filter(matches);
    const ids = new Set(longTerm.map(node => node.id));
    const edges = data.edges.filter(edge => ids.has(edge.from) || ids.has(edge.to));
    const adjacent = new Set(edges.flatMap(edge => [edge.from, edge.to]));
    const neighbours = data.nodes.filter(node => adjacent.has(node.id) && !ids.has(node.id));
    const tasks = options.task ? [options.task] : json('tasks/tasks.json').map(task => task.id);
    const shortTermMatches = tasks.flatMap(shortTerm).filter(matches);
    return { longTerm, neighbours, edges, shortTerm: shortTermMatches };
  }
  if (command === 'remember') {
    const task = identifier(options.task ?? id);
    if (!json('tasks/tasks.json').some(item => item.id === task)) throw Error('Unknown task ' + task);
    const minutes = Number(options.minutes ?? 1440);
    if (!Number.isFinite(minutes * 60000) || minutes <= 0) throw Error('Expected positive memory minutes');
    const entry = { id: randomUUID(), task, type: options.type ?? 'fact',
      title: required(options.title, '--title'), body: required(options.text ?? options.body, '--text'),
      expiresAt: Date.now() + minutes * 60000 };
    if (!types.includes(entry.type)) throw Error('Unknown node type ' + entry.type);
    rejectSecrets(entry);
    append('.flow/memory/' + task + '.jsonl', entry);
    return entry;
  }
  if (command === 'promote') {
    const source = required(options.source, '--source');
    rejectSecrets(source);
    const nodeId = 'memory-' + identifier(id);
    if (data.nodes.some(node => node.id === nodeId)) return { id: nodeId, alreadyPromoted: true };
    const entry = shortTerm(options.task).find(item => item.id === id);
    if (!entry) throw Error('Missing or expired memory ' + id);
    data.nodes.push({ id: nodeId, title: entry.title, body: entry.body, type: entry.type,
      source, status: 'active', supersededBy: null });
    saveGraph(data);
    return { id: nodeId, alreadyPromoted: false };
  }
  const edge = { from: id ?? options.from, to: options.to, type: options.type };
  if (command === 'supersede') {
    const node = data.nodes.find(item => item.id === edge.from);
    if (!node || node.supersededBy || edge.from === edge.to) throw Error('Invalid supersession');
    let next = data.nodes.find(item => item.id === edge.to);
    while (next) {
      if (next.id === node.id) throw Error('Supersession cycle');
      next = data.nodes.find(item => item.id === next.supersededBy);
    }
    node.status = 'superseded';
    node.supersededBy = edge.to;
    edge.type = 'supersedes';
    [edge.from, edge.to] = [edge.to, edge.from];
  }
  if (data.edges.some(item => item.from === edge.from && item.to === edge.to && item.type === edge.type)) {
    throw Error('Duplicate edge');
  }
  data.edges.push(edge);
  saveGraph(data);
  return edge;
}
