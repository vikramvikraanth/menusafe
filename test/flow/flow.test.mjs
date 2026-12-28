import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../../scripts/flow.mjs', import.meta.url));
const guard = fileURLToPath(new URL('../../scripts/hooks/guard.mjs', import.meta.url));
const execute = promisify(execFile);
const task = (id, location = id, verify = []) => ({
  id, title: id, day: 1, stage: 'Build', paths: [location], dependsOn: [], skills: [], verify
});

function fixture(t, tasks = [task('a')]) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'menusafe-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  const file = name => path.join(root, name);
  function write(name, value) {
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.writeFileSync(file(name), typeof value === 'string' ? value : JSON.stringify(value));
  }
  const read = name => fs.readFileSync(file(name), 'utf8');
  write('tasks/tasks.json', tasks);
  for (const name of ['menusafe-task-loop', 'menusafe-evidence']) {
    write(`.agents/skills/${name}/SKILL.md`, name);
  }
  write('tasks/state.json', {});
  write('memory/graph.json', { nodes: [], edges: [] });
  const args = words => [cli, ...words, '--json'];
  const options = { cwd: root, env: { ...process.env, FLOW_ROOT: root }, encoding: 'utf8' };
  const invoke = (...words) => spawnSync(process.execPath, args(words), options);
  function run(...words) {
    const result = invoke(...words);
    if (result.status !== 0) throw Error(result.stderr || result.error);
    return JSON.parse(result.stdout);
  }
  const race = ids => Promise.allSettled(ids.map((id, i) =>
    execute(process.execPath, args(['claim', id, '--agent', 'worker' + i]), options)));
  const parallel = commands => Promise.allSettled(commands.map(words =>
    execute(process.execPath, args(words), options)));
  return { file, write, read, run, invoke, race, parallel };
}

const note = (id, title, body, ...flags) => ['brain', 'add', id, '--type', 'insight',
  '--title', title, '--body', body, '--source', 'fixture', ...flags];

test('vault ranks matches, limits recall and keeps private notes out of the index', t => {
  const { run, read, write } = fixture(t);
  write('memory/graph.json', { nodes: [{ id: 'rule', type: 'constraint', title: 'Rule',
    status: 'active', source: 'fixture', body: 'test', supersededBy: null }], edges: [] });
  const capture = run('brain', 'capture', 'recipe draft');
  assert.match(capture.file, /^brain\/private\/inbox\//);
  run(...note('body', 'Draft', 'recipe'));
  run(...note('tag', 'Menu', 'draft', '--tags', 'recipe'));
  run(...note('title', 'Recipe', '[[tag]] [[graph:rule]]'));
  const hits = run('brain', 'search', 'recipe');
  assert.deepEqual(hits.slice(0, 2).map(hit => hit.id), ['title', 'tag']);
  assert.equal(hits.find(hit => hit.id === capture.id).private, true);
  assert.deepEqual(run('recall', 'recipe').notes, hits.slice(0, 3));
  assert.deepEqual(run('brain', 'links', 'tag').backlinks, ['title']);
  assert.deepEqual(run('brain', 'links', 'title').outgoing, ['tag', 'graph:rule']);
  assert.deepEqual(run('brain', 'links', 'graph:rule').backlinks, ['title']);
  assert.throws(() => run(...note('leak', 'Draft', '[[' + capture.id + ']]')), /private/);
  run('brain', 'index');
  const index = read('brain/INDEX.md');
  assert.doesNotMatch(index, /capture|Inbox/);
  run('brain', 'index');
  assert.equal(read('brain/INDEX.md'), index);
});

test('concurrent adds preserve distinct notes and repeat without rewriting', async t => {
  const { parallel, run, read } = fixture(t);
  const commands = ids.slice(0, 8).map(id => note(id, id, 'draft'));
  for (const result of await parallel([...commands, commands[0]])) assert.ifError(result.reason);
  assert.equal(run('brain', 'check').checked, 8);
  const file = 'brain/insights/job0.md';
  const original = read(file);
  assert.equal(run(...commands[0]).added, false);
  assert.equal(read(file), original);
  assert.throws(() => run(...note('job0', 'Other', 'draft')), /Duplicate/);
  assert.throws(() => run('brain', 'add', '--type', 'lesson', '--title', 'Draft', '--body', 'text'), /source/);
});

test('both checks inspect edited notes and graph references', t => {
  const { run, write, read } = fixture(t);
  const file = run(...note('draft', 'Draft', 'text')).file;
  const original = read(file);
  write('brain/private/draft.md', original);
  write(file, original.replace('source: "fixture"', 'source: ""'));
  assert.throws(() => run('brain', 'check'), /source/);
  assert.throws(() => run(...note('draft', 'Draft', 'replacement')), /frontmatter/);
  write(file, original + '[[missing]] [[graph:absent]] test@example.org +44 7700 900123 api_key=example123456');
  for (const command of [['brain', 'check'], ['check']]) {
    assert.throws(() => run(...command), error =>
      ['Duplicate', 'broken link', 'email', 'phone', 'secret'].every(word => error.message.includes(word)));
  }
});

const ids = Array.from({ length: 20 }, (_, i) => 'job' + i);
const claim = (run, id = 'a') => run('claim', id, '--agent', 'worker');

test('every project task names installed skills', () => {
  const tasks = JSON.parse(fs.readFileSync(new URL('../../tasks/tasks.json', import.meta.url)));
  for (const item of tasks) {
    assert.ok(Array.isArray(item.skills), item.id);
    for (const name of item.skills) {
      const file = new URL(`../../.agents/skills/${name}/SKILL.md`, import.meta.url);
      assert.ok(fs.statSync(file).isFile(), item.id);
    }
  }
});

test('next and claim resolve unique skill paths and check rejects unknown skills', t => {
  const { run, write, invoke } = fixture(t, [{ ...task('a'), skills: ['custom', 'menusafe-evidence'] }]);
  write('.agents/skills/custom/SKILL.md', 'custom');
  const paths = ['menusafe-task-loop', 'menusafe-evidence', 'custom']
    .map(name => `.agents/skills/${name}/SKILL.md`);
  assert.deepEqual(run('next').task.skills, paths);
  assert.deepEqual(claim(run).skills, paths);
  write('tasks/tasks.json', [task('a'), { ...task('b'), skills: ['missing'] }]);
  const result = invoke('check');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown skill missing for b/);
});
const finish = (run, token) => run('done', 'a', '--token', token, '--manual-evidence', 'test fixture');

test('20 processes race for one lease', async t => {
  const { race } = fixture(t);
  const results = await race(ids.map(() => 'a'));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  for (const result of results.filter(item => item.status === 'rejected')) {
    assert.match(result.reason.stderr, /already leased/);
  }
});

for (const stale of [false, true]) {
  test('20 parallel claims preserve every update' + (stale ? ' after stale lock recovery' : ''), async t => {
    const { race, write, read } = fixture(t, ids.map(id => task(id)));
    if (stale) write('.flow/lock/2147483647.dead-owner', '');
    const results = await race(ids);
    for (const result of results) assert.ifError(result.reason);
    for (const name of ['tasks/state.json', '.flow/leases.json']) {
      assert.deepEqual(Object.keys(JSON.parse(read(name))).sort(), [...ids].sort());
    }
    assert.equal(read('PROGRESS.md').match(/in_progress/g).length, 20);
  });
}

test('overlap, dependencies, release, block and reopen', t => {
  const { run } = fixture(t, [task('a', 'Src/Menu/'), task('b', 'src\\MENU\\one.csv'),
    task('c', 'src'), { ...task('d'), dependsOn: ['a'] }]);
  const { token } = claim(run);
  assert.throws(() => claim(run, 'b'), /overlap/);
  assert.throws(() => claim(run, 'c'), /overlap/);
  assert.throws(() => claim(run, 'd'), /dependencies/);
  assert.equal(run('next').task, null);
  run('release', 'a', '--token', token);
  const second = claim(run);
  run('block', 'a', '--token', second.token, '--reason', 'waiting');
  assert.throws(() => claim(run), /blocked/i);
  run('reopen', 'a', '--reason', 'resolved');
  finish(run, claim(run).token);
  assert.ok(claim(run, 'd').token);
});

test('expired work shows a resume line and keeps its history through completion', t => {
  const { run, read } = fixture(t);
  const { token } = run('claim', 'a', '--agent', 'worker', '--minutes', '0.00001');
  const stopped = run('stopped').tasks[0];
  assert.equal(stopped.attempts, 1);
  assert.equal(stopped.lastReason, 'Lease expired');
  assert.match(stopped.resume, /claim a .*review/i);
  const fresh = claim(run);
  assert.equal(run('status').tasks[0].attempts, 2);
  assert.equal(run('status').tasks[0].lastReason, 'Lease expired');
  assert.deepEqual(run('stopped').tasks, []);
  finish(run, fresh.token);
  const complete = run('status').tasks[0];
  assert.equal(complete.attempts, 2);
  assert.equal(complete.lastReason, 'Lease expired');
  assert.equal(complete.resume, undefined);
  assert.deepEqual(run('stopped').tasks, []);
  const state = read('tasks/state.json');
  assert.ok(!state.includes(token) && !state.includes(fresh.token));
});

test('release and reclaim count attempts without saving private worker details', t => {
  const { run, read } = fixture(t);
  const { token } = run('claim', 'a', '--agent', 'private-worker');
  run('release', 'a', '--token', token);
  assert.equal(run('stopped').tasks[0].lastReason, 'Released');
  const fresh = claim(run);
  assert.equal(run('status').tasks[0].attempts, 2);
  assert.equal(run('status').tasks[0].lastReason, 'Released');
  assert.doesNotMatch(read('tasks/state.json'), /private-worker/);
  finish(run, fresh.token);
});

test('legacy unfinished state can be reclaimed without a lease file', t => {
  const { run, write } = fixture(t);
  write('tasks/state.json', { a: { status: 'in_progress', agent: 'old' } });
  assert.equal(run('status').tasks[0].attempts, 1);
  claim(run);
  assert.equal(run('status').tasks[0].attempts, 2);
  assert.equal(run('status').tasks[0].lastReason, 'Lease expired');
});

test('expired tokens fail on all lease operations and after reclaim', t => {
  const { run } = fixture(t);
  const { token } = run('claim', 'a', '--agent', 'worker', '--minutes', '0.00001');
  for (const action of ['heartbeat', 'release', 'block', 'done']) {
    const extra = action === 'block' ? ['--reason', 'waiting'] : [];
    assert.throws(() => run(action, 'a', '--token', token, ...extra), /expired/);
  }
  assert.equal(run('next').task.id, 'a');
  const fresh = claim(run);
  assert.throws(() => finish(run, token), /expired/);
  assert.ok(run('heartbeat', 'a', '--token', fresh.token).expiresAt > Date.now());
});

test('manual evidence, idempotence, deterministic progress and stale detection', t => {
  const { run, read, write, invoke } = fixture(t, [task('a', 'folder')]);
  write('folder/item', 'first\r\n');
  const { token } = claim(run);
  assert.throws(() => run('done', 'a', '--token', token), /manual-evidence/);
  finish(run, token);
  const state = read('tasks/state.json');
  const progress = read('PROGRESS.md');
  const leases = read('.flow/leases.json');
  assert.equal(run('done', 'a').alreadyDone, true);
  assert.equal(read('tasks/state.json'), state);
  assert.equal(read('PROGRESS.md'), progress);
  assert.equal(read('.flow/leases.json'), leases);
  assert.equal(invoke('check').status, 0);
  assert.equal(run('next').task, null);
  assert.throws(() => claim(run), /complete/);
  run('progress');
  assert.equal(read('tasks/state.json'), state);
  assert.equal(read('PROGRESS.md'), progress);
  write('folder/item', 'first\n');
  assert.equal(invoke('check').status, 0);
  write('folder/item', 'second');
  const stale = invoke('check');
  assert.equal(stale.status, 1);
  assert.deepEqual(JSON.parse(stale.stdout).stale, ['a']);
  assert.throws(() => run('done', 'a'), /stale/);
  write('folder/item', 'first');
  write('tasks/tasks.json', [{ ...task('a', 'folder'), title: 'changed' }]);
  assert.deepEqual(JSON.parse(invoke('check').stdout).stale, ['a']);
  assert.equal(read('tasks/state.json'), state);
});

test('failed verification keeps the lease and successful verification runs once', t => {
  const { run, read, write } = fixture(t, [task('a', 'a', [['node', 'verify.mjs']])]);
  const { token } = claim(run);
  write('verify.mjs', 'process.exit(1)');
  assert.throws(() => run('done', 'a', '--token', token), /Verification failed/);
  assert.equal(run('status').tasks[0].status, 'in_progress');
  write('verify.mjs', 'import fs from "node:fs"; fs.appendFileSync("count", "x")');
  run('done', 'a', '--token', token);
  run('done', 'a', '--token', token);
  assert.equal(read('count'), 'x');
});

test('verification can call the gate and cannot complete a released lease', t => {
  const { run, write } = fixture(t, [task('a', 'a', [['node', 'verify.mjs']])]);
  const { token } = claim(run);
  write('verify.mjs', 'import { execFileSync } from "node:child_process";\n' +
    'execFileSync(process.execPath, ' + JSON.stringify([cli, 'release', 'a', '--token', token]) + ')');
  assert.throws(() => run('done', 'a', '--token', token), /expired/);
  assert.equal(run('status').tasks[0].status, 'pending');
});

test('a changed path requires a fresh claim', t => {
  const { run, write } = fixture(t);
  const { token } = claim(run);
  write('tasks/tasks.json', [task('a', 'different')]);
  assert.throws(() => finish(run, token), /paths changed/);
  run('release', 'a', '--token', token);
  finish(run, claim(run).token);
});

test('memory expiry, promotion, direct neighbours and supersession', t => {
  const { run, read } = fixture(t);
  const remember = (text, minutes) => run('remember', '--task', 'a', '--title', text, '--text', text, '--minutes', minutes);
  remember('temporary', '0.00001');
  assert.deepEqual(run('recall', 'temporary').shortTerm, []);
  const entry = remember('recipe', '5');
  assert.equal(run('recall', 'recipe').shortTerm.length, 1);
  const promote = item => run('promote', item.id, '--task', 'a', '--source', 'fixture');
  assert.throws(() => run('promote', entry.id, '--task', 'a'), /source/);
  const first = promote(entry);
  const graph = read('memory/graph.json');
  assert.equal(promote(entry).alreadyPromoted, true);
  assert.equal(read('memory/graph.json'), graph);
  const second = promote(remember('menu', '5'));
  run('link', first.id, '--to', second.id, '--type', 'supports');
  assert.equal(run('recall', 'recipe').neighbours[0].id, second.id);
  run('supersede', first.id, '--to', second.id);
  assert.equal(run('recall', 'recipe').longTerm[0].status, 'superseded');
  assert.throws(() => run('supersede', second.id, '--to', first.id), /cycle/);
});

test('risk updates preserve open status and reject unsafe or unrelated edits', t => {
  const { run, write, read } = fixture(t);
  const risk = { id: 'date', type: 'risk', title: 'Dates', status: 'open', body: 'Unknown',
    source: 'brief', supersededBy: null };
  write('memory/graph.json', { nodes: [risk], edges: [] });
  const update = (id, body) => run('risk', id, '--body', body, '--source', 'plan');
  assert.deepEqual(update('date', 'Check tomorrow'), { ...risk, body: 'Check tomorrow', source: 'plan' });
  const saved = read('memory/graph.json');
  assert.throws(() => update('unknown', 'Test'), /Unknown open risk/);
  assert.throws(() => update('date', 'password=example123456'), /Possible secret/);
  assert.equal(read('memory/graph.json'), saved);
});

test('graph validation rejects duplicates, unknown types and dangling references', t => {
  const { run, write } = fixture(t);
  const node = { id: 'a', title: 'A', type: 'fact', status: 'active', body: 'test', source: 'fixture', supersededBy: null };
  for (const [nodes, edges, error] of [
    [[node, node], [], /Duplicate/],
    [[{ ...node, type: 'other' }], [], /Unknown node/],
    [[node], [{ from: 'a', to: 'b', type: 'supports' }], /Dangling/],
    [[node], [{ from: 'a', to: 'a', type: 'other' }], /Unknown edge/],
    [[{ ...node, supersededBy: 'b' }], [], /Dangling/]
  ]) {
    write('memory/graph.json', { nodes, edges });
    assert.throws(() => run('check'), error);
  }
});

test('secrets are rejected in short and long term memory', t => {
  const { run, file, read } = fixture(t);
  for (const text of ['api_key=example123456', 'Bearer example123456', '-----BEGIN PRIVATE KEY-----']) {
    assert.throws(() => run('remember', 'a', '--title', 'test', '--text=' + text), /secret/);
  }
  assert.equal(fs.existsSync(file('.flow/memory/a.jsonl')), false);
  const entry = run('remember', 'a', '--title', 'test', '--text', 'plain');
  assert.throws(() => run('promote', entry.id, '--task', 'a', '--source', 'token=example123456'), /secret/);
  assert.deepEqual(JSON.parse(read('memory/graph.json')).nodes, []);
});

test('accepted decisions retain advisers and evidence preserves unknowns', t => {
  const { run } = fixture(t);
  const { id } = run('decision', 'request', '--title', 'Scope', '--question', 'Which?', '--options', 'A or B');
  assert.throws(() => run('decision', 'accept', id, '--reason', 'test'), /answer/);
  run('decision', 'answer', id, '--by', 'Example', '--text', 'A');
  assert.match(run('decision', 'accept', id, '--reason', 'test').source, /Example/);
  assert.equal(run('decision', 'list')[0].accepted, true);
  assert.throws(() => run('evidence', 'add', '--task', 'a'), /reason/);
  const record = run('evidence', 'add', '--task', 'a', '--reason', 'fixture', '--result', 'fixture');
  assert.equal(record.tokens, null);
  assert.equal(record.model, null);
  assert.equal(record.sessionId, null);
  assert.equal(run('evidence', 'report').missing.includes('Build'), false);
});

test('evidence rejects families and secrets and applies append-only corrections once', t => {
  const { run, read, write } = fixture(t);
  const file = 'evidence/runs.jsonl';
  const original = { timestamp: '2026-12-27T18:00:00.000Z', stage: 'Build', task: 'a', model: 'GPT-6' };
  write(file, JSON.stringify(original) + '\n');
  const before = read(file);
  const add = (...args) => run('evidence', 'add', '--task', 'a', '--reason', 'fixture', ...args);
  for (const model of ['GPT-6', 'gpt-6.2', ' GPT-6 ']) {
    assert.throws(() => add('--model', model), /exact model/);
  }
  assert.throws(() => add('--result', 'password=example123456'), /secret/);
  const correct = (id, ...args) => run('evidence', 'correct', id, '--reason', 'session log', ...args);
  assert.throws(() => correct('unknown', '--effort', 'high'), /original/);
  assert.throws(() => correct(original.timestamp, '--model', 'GPT-6'), /exact model/);
  assert.throws(() => correct(original.timestamp, '--effort', 'Bearer example123456'), /secret/);
  assert.equal(read(file), before);
  const change = correct(original.timestamp, '--model', 'gpt-6.2-sol', '--effort', 'medium');
  assert.equal(change.corrects, original.timestamp);
  assert.ok(read(file).startsWith(before));
  const added = add('--model', 'gpt-6.3-astra');
  assert.equal(correct(added.id, '--run-reason', 'updated').changes.reason, 'updated');
  correct(added.id, '--effort', 'high');
  const row = run('evidence', 'report').rows.find(row => row.stage === 'Build');
  assert.equal(row.count, 2);
  assert.deepEqual(row.models, ['gpt-6.2-sol / medium', 'gpt-6.3-astra / high']);
});

test('hook blocks direct edits and force pushes, allows reads and handles malformed input', () => {
  function check(command, tool_name = 'Bash') {
    const tool_input = typeof command === 'string' ? { command } : command;
    const input = JSON.stringify({ tool_name, tool_input });
    const result = spawnSync(process.execPath, [guard], { input, encoding: 'utf8' });
    assert.equal(result.status, 0);
    return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.permissionDecision : 'allow';
  }
  const gate = 'node scripts/flow.mjs done setup --token x --manual-evidence memory/graph.json';
  assert.equal(check(gate), 'allow');
  assert.equal(check({ cmd: gate + ' --json' }, 'exec_command'), 'allow');
  for (const suffix of ['; Set-Content tasks/state.json x', ' && echo x > memory/graph.json',
    ' > evidence/runs.jsonl', ' | tee .flow/log', '\nrm tasks/state.json']) {
    assert.equal(check(gate + suffix), 'deny');
  }
  for (const command of ['echo x > tasks/state.json', 'Set-Content MEMORY\\graph.json x',
    'rm .flow/lock', 'git push -f', 'git push --force-with-lease', 'git push origin +main']) {
    assert.equal(check(command), 'deny', command);
  }
  assert.equal(check('*** Update File: evidence/runs.jsonl', 'apply_patch'), 'deny');
  assert.equal(check({ path: 'tasks/state.json', content: '{}' }, 'write_file'), 'deny');
  assert.equal(check({ path: 'memory/graph.json' }, 'read_file'), 'allow');
  assert.equal(check({ cmd: 'git push --force' }, 'exec_command'), 'deny');
  for (const command of ['cat tasks/state.json', 'Get-Content .flow/log', 'node scripts/flow.mjs status',
    'git push origin main', 'echo x > tasks/tasks.json']) assert.equal(check(command), 'allow', command);
  assert.equal(spawnSync(process.execPath, [guard], { input: '{' }).status, 0);
});

test('only fix can share another task file', () => {
  const tasks = JSON.parse(fs.readFileSync(new URL('../../tasks/tasks.json', import.meta.url)));
  const owners = new Map();
  for (const item of tasks.filter(item => item.id !== 'fix')) {
    for (const name of item.paths) {
      const key = name.toLowerCase();
      assert.ok(!owners.has(key), name + ' shared by ' + owners.get(key) + ' and ' + item.id);
      owners.set(key, item.id);
    }
  }
});
