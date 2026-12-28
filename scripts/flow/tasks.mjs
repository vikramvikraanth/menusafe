import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { root, json, save, write, locked, identifier, required } from './storage.mjs';
import { brain } from './brain.mjs';

export const stages = ['Understand', 'Plan', 'Build', 'Test', 'Review', 'Document', 'Ship', 'Automate'];
const stateFile = 'tasks/state.json';
const leaseFile = '.flow/leases.json';
const hash = text => createHash('sha256').update(text).digest('hex');

function normalize(value) {
  const name = path.posix.normalize(required(value, 'path').replaceAll('\\', '/')).replace(/\/$/, '');
  if (!name || name === '.' || name === '..' || name.startsWith('../') || name.startsWith('/') || name.includes(':')) {
    throw Error('Invalid task path ' + value);
  }
  return name;
}

function overlaps(a, b) {
  const left = normalize(a).toLowerCase();
  const right = normalize(b).toLowerCase();
  return left === right || left.startsWith(right + '/') || right.startsWith(left + '/');
}

function fingerprint(task, checkout) {
  const digest = createHash('sha256');
  function visit(name) {
    const file = path.join(checkout, name);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    digest.update(JSON.stringify([name, stat?.isDirectory() ?? null]));
    if (stat?.isSymbolicLink()) throw Error('Symlink in task paths ' + name);
    if (stat?.isDirectory()) {
      for (const child of fs.readdirSync(file).sort()) {
        if (name === 'brain' && ['private', '.obsidian'].includes(child)) continue;
        visit(name + '/' + child);
      }
    } else if (stat?.isFile()) {
      const bytes = fs.readFileSync(file);
      const text = bytes.toString('utf8');
      const normalized = !bytes.includes(0) && Buffer.from(text).equals(bytes)
        ? text.replaceAll('\r\n', '\n') : bytes;
      digest.update(hash(normalized));
    } else if (stat) throw Error('Unsupported file ' + name);
  }
  digest.update(JSON.stringify(task));
  for (const name of task.paths) visit(normalize(name));
  return digest.digest('hex');
}

function skillPaths(task) {
  const names = new Set(['menusafe-task-loop', 'menusafe-evidence', ...task.skills]);
  return Array.from(names, name => {
    const file = `.agents/skills/${identifier(name)}/SKILL.md`;
    if (!fs.statSync(path.join(root, file), { throwIfNoEntry: false })?.isFile()) {
      throw Error(`Unknown skill ${name} for ${task.id}`);
    }
    return file;
  });
}

function load() {
  const tasks = json('tasks/tasks.json');
  const state = json(stateFile);
  const leases = json(leaseFile, '{}');
  const skills = new Map();
  for (const task of tasks) {
    if (skills.has(identifier(task.id))) throw Error('Duplicate task ' + task.id);
    if (!Array.isArray(task.paths) || !Array.isArray(task.dependsOn) || !Array.isArray(task.verify) ||
        task.verify.some(argv => !Array.isArray(argv) || !argv.length || argv.some(arg => typeof arg !== 'string'))) {
      throw Error('Invalid task ' + task.id);
    }
    if (!Array.isArray(task.skills)) throw Error('Expected skills array for ' + task.id);
    skills.set(task.id, skillPaths(task));
    task.paths.forEach(normalize);
  }
  for (const task of tasks) {
    if (task.dependsOn.some(id => !skills.has(id))) throw Error('Unknown dependency for ' + task.id);
  }
  return { tasks, state, leases, skills };
}

function progress(tasks, state) {
  const rows = tasks.map(task => {
    const record = state[task.id];
    return '| ' + [task.day, task.stage, task.id, task.title, record?.status ?? 'pending'].join(' | ') + ' |';
  });
  const count = tasks.filter(task => state[task.id]?.status === 'done').length;
  write('PROGRESS.md', ['# MenuSafe progress', '', count + ' of ' + tasks.length + ' complete', '',
    '| Day | Stage | Task | Title | Status |', '| --- | --- | --- | --- | --- |', ...rows, ''].join('\n'));
}

function expiry(options) {
  const minutes = Number(options.minutes ?? process.env.FLOW_LEASE_MINUTES ?? 45);
  if (!Number.isFinite(minutes * 60000) || minutes <= 0) throw Error('Expected positive lease minutes');
  return Date.now() + minutes * 60000;
}

function history(record, lease) {
  return {
    attempts: record?.attempts ?? (record ? 1 : 0),
    lastReason: record?.status === 'in_progress' && !lease ? 'Lease expired' : record?.lastReason
  };
}

function inspect(command, id, options, verified) {
  const { tasks, state, leases, skills } = load();
  // A linked worktree has a .git file. A standalone FLOW_ROOT fixture is its own checkout.
  const linked = fs.statSync('.git', { throwIfNoEntry: false })?.isFile();
  const checkout = linked && process.env.FLOW_ROOT ? path.resolve('.') : root;
  const active = Object.values(leases).filter(lease => lease.expiresAt > Date.now() &&
    state[lease.id]?.status === 'in_progress');
  const conflict = task => active.find(lease => lease.paths.some(a => task.paths.some(b => overlaps(a, b))));
  const ready = task => task.dependsOn.every(dep => state[dep]?.status === 'done');
  const status = task => {
    const record = state[task.id];
    const lease = active.find(item => item.id === task.id);
    let value = record?.status ?? 'pending';
    if (value === 'in_progress' && !lease) value = 'expired';
    if (command === 'check' && value === 'done' && record.fingerprint !== fingerprint(task, checkout)) value = 'stale';
    const previous = history(record, lease);
    const stopped = value === 'expired' || (value === 'pending' && previous.attempts > 0);
    const resume = stopped ? 'Run claim ' + task.id + ' --agent <name>, then review changes and evidence before continuing.' : undefined;
    return { id: task.id, title: task.title, status: value, agent: lease?.agent, expiresAt: lease?.expiresAt,
      reason: record?.reason, ...previous, resume };
  };
  if (command === 'stopped') return { tasks: tasks.map(status).filter(row => row.resume) };
  if (command === 'status' || command === 'check') {
    const vault = command === 'check' ? { brain: brain('check') } : {};
    const rows = tasks.map(status);
    return { tasks: rows, stale: rows.filter(row => row.status === 'stale').map(row => row.id), ...vault };
  }
  if (command === 'progress') {
    progress(tasks, state);
    return { updated: 'PROGRESS.md' };
  }
  if (command === 'next') {
    const task = tasks.find(task => ['pending', 'expired'].includes(status(task).status) && ready(task) && !conflict(task));
    return { task: task ? { ...task, skills: skills.get(task.id) } : null };
  }

  const task = tasks.find(item => item.id === id);
  if (!task) throw Error('Unknown task ' + id);
  const record = state[id];
  const lease = active.find(item => item.id === id);
  const token = options.token;
  const completed = record?.status === 'done';
  if (command === 'done' && completed) {
    if (record.fingerprint !== fingerprint(task, checkout)) throw Error('Task is stale. Reopen it first');
    return { id, alreadyDone: true };
  }
  if (command === 'claim') {
    if (completed) throw Error(id + ' is complete');
    if (record?.status === 'blocked') throw Error('Blocked task must be reopened');
    if (lease) throw Error(id + ' is already leased');
    if (!ready(task)) throw Error('Unfinished dependencies for ' + id);
    const other = conflict(task);
    if (other) throw Error('Paths overlap active lease ' + other.id);
    leases[id] = { id, agent: required(options.agent, '--agent'), token: randomUUID(),
      expiresAt: expiry(options), paths: task.paths, checkout };
    const previous = history(record);
    state[id] = { ...previous, status: 'in_progress', attempts: previous.attempts + 1 };
  } else if (command === 'reopen') {
    if (lease) throw Error('Task has an active lease');
    if (!record) throw Error('Task is already pending');
    state[id] = { ...history(record), status: 'pending', reason: required(options.reason, '--reason') };
  } else {
    if (!lease || lease.token !== token || lease.expiresAt <= Date.now()) {
      throw Error('Invalid or expired lease token for ' + id);
    }
    if (lease.checkout !== checkout) throw Error('Use the claiming checkout');
    if (command === 'heartbeat') {
      lease.expiresAt = expiry(options);
      save(leaseFile, leases);
      return { id, expiresAt: lease.expiresAt };
    }
    if (command === 'release') state[id] = { ...history(record, lease), status: 'pending', lastReason: 'Released' };
    if (command === 'block') state[id] = { ...history(record, lease), status: 'blocked', reason: required(options.reason, '--reason') };
    if (command === 'done') {
      if (JSON.stringify(lease.paths) !== JSON.stringify(task.paths)) {
        throw Error('Claimed paths changed. Release and claim again');
      }
      if (!ready(task)) throw Error('Unfinished dependencies for ' + id);
      if (!task.verify.length) required(options['manual-evidence'], '--manual-evidence');
      const current = fingerprint(task, checkout);
      if (!verified) return { verify: task.verify, checkout, fingerprint: current };
      if (current !== verified) throw Error('Task or files changed during verification');
      if (Date.now() >= lease.expiresAt) throw Error('Lease expired during verification');
      state[id] = { ...history(record, lease), status: 'done', fingerprint: current, completedAt: new Date().toISOString(),
        manualEvidence: options['manual-evidence'] ?? null, verify: task.verify };
    }
  }
  if (command !== 'claim') delete leases[id];
  save(leaseFile, leases);
  save(stateFile, state);
  progress(tasks, state);
  if (command === 'claim') return { ...leases[id], skills: skills.get(id) };
  return { id, status: state[id].status, alreadyDone: false };
}

export async function taskCommand(command, id, options) {
  const result = await locked(() => inspect(command, id, options));
  if (!result.verify) return result;
  for (const [program, ...args] of result.verify) {
    const run = spawnSync(program, args, { cwd: result.checkout, encoding: 'utf8', shell: false });
    if (run.status !== 0) throw Error('Verification failed for ' + program + ': ' +
      (run.error?.message || run.stderr || run.stdout || run.signal || run.status));
  }
  return locked(() => inspect(command, id, options, result.fingerprint));
}
