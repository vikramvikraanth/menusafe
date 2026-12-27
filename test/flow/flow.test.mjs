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
  id, title: id, day: 1, stage: 'Build', paths: [location], dependsOn: [], verify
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
  write('tasks/state.json', {});
  write('memory/graph.json', { nodes: [], edges: [] });
  const args = words => [cli, ...words, '--json'];
  const options = { cwd: root, env: { ...process.env, FLOW_ROOT: root }, encoding: 'utf8' };
  function run(...words) {
    const result = spawnSync(process.execPath, args(words), options);
    if (result.status !== 0) throw Error(result.stderr || result.error);
    return JSON.parse(result.stdout);
  }
  const race = ids => Promise.allSettled(ids.map((id, i) =>
    execute(process.execPath, args(['claim', id, '--agent', 'worker' + i]), options)));
  return { file, write, read, run, race };
}

const ids = Array.from({ length: 20 }, (_, i) => 'job' + i);
const claim = (run, id = 'a') => run('claim', id, '--agent', 'worker');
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
  const { run, read, write } = fixture(t, [task('a', 'folder')]);
  write('folder/item', 'first');
  const { token } = claim(run);
  assert.throws(() => run('done', 'a', '--token', token), /manual-evidence/);
  finish(run, token);
  const state = read('tasks/state.json');
  const progress = read('PROGRESS.md');
  assert.equal(finish(run, token).alreadyDone, true);
  assert.equal(run('next').task, null);
  assert.throws(() => claim(run), /complete/);
  run('progress');
  assert.equal(read('tasks/state.json'), state);
  assert.equal(read('PROGRESS.md'), progress);
  write('folder/item', 'second');
  assert.deepEqual(run('check').stale, ['a']);
  assert.throws(() => finish(run, token), /stale/);
  write('folder/item', 'first');
  write('tasks/tasks.json', [{ ...task('a', 'folder'), title: 'changed' }]);
  assert.deepEqual(run('check').stale, ['a']);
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
  const record = run('evidence', 'add', '--task', 'a', '--result', 'fixture');
  assert.equal(record.tokens, null);
  assert.equal(record.model, null);
  assert.equal(record.sessionId, null);
  assert.equal(run('evidence', 'report').missing.includes('Build'), false);
});

test('hook blocks direct edits and force pushes, allows reads and handles malformed input', () => {
  function check(command, tool_name = 'Bash') {
    const tool_input = typeof command === 'string' ? { command } : command;
    const input = JSON.stringify({ tool_name, tool_input });
    const result = spawnSync(process.execPath, [guard], { input, encoding: 'utf8' });
    assert.equal(result.status, 0);
    return result.stdout ? JSON.parse(result.stdout).hookSpecificOutput.permissionDecision : 'allow';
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
