import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { at, identifier, read, required, write } from './storage.mjs';
import { graph, rejectSecrets } from './memory.mjs';

const folders = { source: 'sources', insight: 'insights', lesson: 'lessons', question: 'questions' };
const fields = ['id', 'title', 'type', 'status', 'source', 'created', 'tags'];

function files(dir = 'brain') {
  const stat = fs.lstatSync(at(dir), { throwIfNoEntry: false });
  if (!stat) return [];
  if (stat.isSymbolicLink()) throw Error('Symlink in vault');
  if (!stat.isDirectory()) return /\.md$/i.test(dir) && dir !== 'brain/INDEX.md' ? [dir] : [];
  return fs.readdirSync(at(dir)).sort().filter(name => name !== '.obsidian')
    .flatMap(name => files(dir + '/' + name));
}

function parse(file, text) {
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text.replaceAll('\r\n', '\n'));
  if (!match) throw Error('Missing frontmatter');
  const note = { file, private: file.toLowerCase().startsWith('brain/private/'),
    body: text.replaceAll('\r\n', '\n').slice(match[0].length).trim() };
  for (const line of match[1].split('\n')) {
    const pair = /^(\w+):\s*(.*)$/.exec(line);
    if (!pair || !fields.includes(pair[1]) || Object.hasOwn(note, pair[1])) throw Error('Invalid frontmatter');
    const [, key, raw] = pair;
    if (key === 'tags' && /^\[.*\]$/.test(raw) && !raw.includes('"')) {
      note.tags = raw.slice(1, -1).split(',').map(tag => tag.trim()).filter(Boolean);
    } else {
      note[key] = raw.startsWith('"') || raw.startsWith('[') ? JSON.parse(raw) : raw;
    }
  }
  for (const key of fields.slice(0, -1)) required(note[key], key);
  identifier(note.id);
  if (!Array.isArray(note.tags) || note.tags.some(tag => typeof tag !== 'string')) throw Error('Invalid tags');
  if (!Object.hasOwn(folders, note.type) && !(note.private && note.type === 'capture')) throw Error('Invalid type');
  if (!file.endsWith('/' + note.id + '.md')) throw Error('Filename must match id');
  if (!note.private && file !== 'brain/' + folders[note.type] + '/' + note.id + '.md') {
    throw Error('Invalid public note location');
  }
  note.outgoing = [...new Set([...text.matchAll(/\[\[([^\]\n]+)\]\]/g)].map(link => link[1].trim()))];
  return note;
}

function inspect(file, text, errors) {
  try {
    rejectSecrets(text);
  } catch {
    errors.push(file + ' contains a possible secret');
  }
  if (/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.test(text)) errors.push(file + ' contains an email');
  const content = text.replace(/\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi, '');
  if (/(?:^|[^\w])\+?\d(?:[ ().-]*\d){9,}(?!\w)/m.test(content)) errors.push(file + ' contains a phone number');
  try {
    return parse(file, text);
  } catch (error) {
    errors.push(file + ' ' + (error.message.startsWith('Missing ') ? error.message : 'Invalid note'));
  }
}

function validate(notes, errors) {
  const ids = new Map();
  const graphIds = new Set(graph().nodes.map(node => 'graph:' + node.id));
  for (const note of notes) {
    const key = note.id.toLowerCase();
    if (ids.has(key)) errors.push('Duplicate id ' + note.id);
    ids.set(key, note);
  }
  for (const note of notes) {
    for (const link of note.outgoing) {
      const target = ids.get(link.toLowerCase());
      if (!graphIds.has(link) && target?.id !== link) errors.push(note.id + ' broken link');
      if (!note.private && target?.private) errors.push(note.id + ' links to private note');
    }
  }
  if (errors.length) throw Error(errors.join('\n'));
}

function add(notes, id, options, capture) {
  const type = capture ? 'capture' : required(options.type, '--type');
  if (!capture && !Object.hasOwn(folders, type)) throw Error('Invalid note type');
  const title = capture ? 'Inbox capture' : required(options.title, '--title');
  const source = capture ? 'Private inbox' : required(options.source, '--source');
  const body = required(options.body ?? options.text ?? id, 'text');
  const tags = (options.tags ?? '').split(',').map(tag => tag.trim()).filter(Boolean);
  const status = options.status ?? (capture ? 'inbox' : 'active');
  const privateNote = capture || Boolean(options.private);
  const folder = capture ? 'private/inbox' : (privateNote ? 'private/' : '') + folders[type];
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const explicitId = options.id ?? (options.body || options.text ? id : null);
  const key = identifier(capture ? 'capture-' + randomUUID() : explicitId ?? slug);
  if (key.toLowerCase() === 'index') throw Error('Reserved id');
  const file = 'brain/' + folder + '/' + key + '.md';
  const existing = notes.find(note => note.id.toLowerCase() === key.toLowerCase());
  const created = existing?.created ?? new Date().toISOString().slice(0, 10);
  const metadata = { id: key, title, type, status, source, created, tags };
  const header = fields.map(field => field + ': ' + JSON.stringify(metadata[field]));
  const text = ['---', ...header, '---', '', body, ''].join('\n');
  if (existing) {
    if (existing.file !== file || read(file).replaceAll('\r\n', '\n') !== text) throw Error('Duplicate id ' + key);
    return { id: key, file, added: false };
  }
  if (fs.existsSync(at(file))) throw Error('Note already exists ' + key);
  rejectSecrets(text);
  const errors = [];
  const note = inspect(file, text, errors);
  if (!note) throw Error(errors.join('\n'));
  if (!capture) validate([...notes, note], privateNote ? [] : errors);
  write(file, text);
  return { id: key, file, added: true };
}

function search(notes, query) {
  const term = required(query, 'query').toLowerCase();
  const matches = value => value.toLowerCase().includes(term);
  const score = note => matches(note.title) ? 3 : note.tags.some(matches) ? 2 : matches(note.body) ? 1 : 0;
  return notes.filter(score).sort((a, b) => score(b) - score(a)).map(note => ({
    id: note.id, title: note.title.slice(0, 100), private: note.private, excerpt: note.body.slice(0, 160)
  }));
}

export function brain(action, id, options = {}) {
  const errors = [];
  const notes = files().map(file => inspect(file, read(file), errors)).filter(Boolean);
  if (action === 'search' && errors.some(error => error.endsWith('possible secret'))) {
    throw Error('Possible secret in vault');
  }
  if (action === 'search') return search(notes, id);
  if (action === 'links') {
    const note = notes.find(item => item.id === id);
    if (!note && !graph().nodes.some(node => 'graph:' + node.id === id)) throw Error('Unknown note');
    return { id, outgoing: note?.outgoing ?? [], backlinks: notes.filter(item => item.outgoing.includes(id))
      .map(item => item.id) };
  }
  if (action === 'check') {
    validate(notes, errors);
    return { checked: notes.length };
  }
  if (action === 'index') {
    const visible = notes.filter(note => !note.private);
    validate(visible, errors.filter(error => !error.startsWith('brain/private/')));
    const rows = ['# Brain', ''];
    for (const [type, folder] of Object.entries(folders)) {
      rows.push('## ' + folder, '');
      for (const note of visible.filter(item => item.type === type)) {
        rows.push('- [[' + note.id + ']] ' + note.title.replace(/\s+/g, ' '));
      }
      rows.push('');
    }
    const text = rows.join('\n');
    if (read('brain/INDEX.md', '') !== text) write('brain/INDEX.md', text);
    return { indexed: visible.length };
  }
  if (action === 'add' && errors.some(error => error.endsWith('Invalid note') || error.includes(' Missing '))) {
    throw Error('Fix invalid frontmatter before adding notes');
  }
  return add(notes, id, options, action === 'capture');
}
