import { parseArgs } from 'node:util';
import { locked } from './flow/storage.mjs';
import { taskCommand } from './flow/tasks.mjs';
import { memory } from './flow/memory.mjs';
import { brain } from './flow/brain.mjs';
import { decision, evidence, report } from './flow/records.mjs';

const flags = ['agent', 'token', 'run-reason', 'reason', 'minutes', 'manual-evidence', 'task', 'title', 'text',
  'body', 'type', 'source', 'from', 'to', 'question', 'options', 'by', 'stage', 'model', 'effort',
  'capabilities', 'result', 'session', 'session-id', 'tokens', 'tags', 'status', 'id'];
const commands = {
  'brain capture': 'text', 'brain add': 'id title type status source tags body text private',
  'brain search': '', 'brain links': '', 'brain index': '', 'brain check': '',
  status: '', stopped: '', next: '', progress: '', check: '', claim: 'agent minutes', heartbeat: 'token minutes',
  release: 'token', block: 'token reason', done: 'token manual-evidence', reopen: 'reason',
  remember: 'task title text body type minutes', recall: 'task', promote: 'task source',
  link: 'from to type', supersede: 'from to', risk: 'body source',
  'decision request': 'title question options', 'decision list': '', 'decision answer': 'by text',
  'decision accept': 'reason', 'evidence add': 'stage task model effort reason capabilities result session session-id tokens',
  'evidence correct': 'model effort session-id tokens reason run-reason', 'evidence report': ''
};

async function main() {
  const { positionals, values } = parseArgs({
    options: { ...Object.fromEntries(flags.map(flag => [flag, { type: 'string' }])),
      private: { type: 'boolean' }, json: { type: 'boolean' } },
    allowPositionals: true
  });
  const command = positionals.shift();
  const group = ['decision', 'evidence', 'brain'].includes(command);
  const action = group ? positionals.shift() : null;
  const key = group ? command + ' ' + action : command;
  if (!Object.hasOwn(commands, key)) throw Error('Unknown command ' + key);
  const id = positionals.shift();
  if (id && ['brain index', 'brain check'].includes(key)) throw Error('Unexpected argument');
  const noId = ['status', 'stopped', 'next', 'progress', 'check', 'decision request', 'decision list', 'evidence add', 'evidence report'];
  if (positionals.length || (id && noId.includes(key))) throw Error('Unexpected argument');
  for (const flag of Object.keys(values)) {
    if (flag !== 'json' && !commands[key].split(' ').includes(flag)) throw Error('Unexpected --' + flag);
  }
  let result;
  if (command === 'brain') result = await locked(() => brain(action, id, values));
  else if (command === 'decision') result = await locked(() => decision(action, id, values));
  else if (command === 'evidence') result = await locked(() => evidence(action, values, id));
  else if (['remember', 'recall', 'promote', 'link', 'supersede', 'risk'].includes(command)) {
    result = await locked(() => {
      const data = memory(command, id, values);
      if (command === 'recall') data.notes = brain('search', id).slice(0, 3);
      return data;
    });
  } else result = await taskCommand(command, id, values);

  console.log(key === 'evidence report' && !values.json ? report(result) : JSON.stringify(result, null, 2));
  if (command === 'check' && result.stale.length) process.exitCode = 1;
}

main().catch(error => {
  const message = error.message;
  console.error(process.argv.includes('--json') ? JSON.stringify({ error: message }) : 'flow: ' + message);
  process.exitCode = 1;
});
