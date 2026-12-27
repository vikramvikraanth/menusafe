import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export const root = path.resolve(process.env.FLOW_ROOT || '.');
export const at = name => path.join(root, name);

export function read(name, fallback) {
  try {
    return fs.readFileSync(at(name), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

export const json = (name, fallback) => JSON.parse(read(name, fallback));

export function write(name, contents) {
  const target = at(name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temp = target + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, contents, { flag: 'wx' });
    fs.renameSync(temp, target);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

export const save = (name, value) => write(name, JSON.stringify(value, null, 2) + '\n');

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

// Only unlink the observed owner's unique marker. rmdir can remove only
// an empty directory, so a replacement lock survives competing recoveries.
function recover(lock) {
  try {
    const markers = fs.readdirSync(lock);
    if (markers.length > 1) throw Error('Invalid lock directory');
    if (markers.length) {
      const match = /^(\d+)\.[\w-]+$/.exec(markers[0]);
      if (!match) throw Error('Invalid lock owner');
      if (alive(Number(match[1]))) return;
      fs.unlinkSync(path.join(lock, markers[0]));
    }
    fs.rmdirSync(lock);
  } catch (error) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST', 'EPERM', 'EBUSY'].includes(error.code)) throw error;
  }
}

export async function locked(action) {
  const lock = at('.flow/lock');
  const owner = process.pid + '.' + randomUUID();
  const candidate = at('.flow/' + owner);
  fs.mkdirSync(candidate, { recursive: true });
  fs.writeFileSync(path.join(candidate, owner), '');
  const deadline = Date.now() + 20000;
  try {
    while (true) {
      try {
        // Publish the directory and its owner together.
        fs.renameSync(candidate, lock);
        break;
      } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
        if (Date.now() >= deadline) throw Error('Timed out waiting for flow lock');
        recover(lock);
        await delay(15 + Math.random() * 35);
      }
    }
  } finally {
    fs.rmSync(candidate, { recursive: true, force: true });
  }
  try {
    return action();
  } finally {
    fs.unlinkSync(path.join(lock, owner));
    try {
      fs.rmdirSync(lock);
    } catch (error) {
      if (!['ENOENT', 'ENOTEMPTY', 'EEXIST', 'EPERM', 'EBUSY'].includes(error.code)) throw error;
    }
  }
}

export function identifier(id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(id) || Object.hasOwn(Object.prototype, id)) {
    throw Error('Invalid id');
  }
  return id;
}

export function required(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw Error('Missing ' + label);
  return value.trim();
}

export function lines(name) {
  return read(name, '').split('\n').filter(Boolean).map(line => JSON.parse(line));
}

export function append(name, record) {
  write(name, read(name, '') + JSON.stringify(record) + '\n');
}
