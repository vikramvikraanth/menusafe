import { readFileSync } from 'node:fs';

// Guard rail, not a security boundary. Indirect writes, aliases, computed paths
// and tools that bypass hooks can evade these checks.
const protectedPath = /(?:^|[^\w.-])(?:tasks\/state\.json|memory\/graph\.json|evidence\/runs\.jsonl|\.flow)(?=$|[^\w.-])/i;
const forcePush = /\bgit\b[^;\n|&]*\bpush\b[^;\n|&]*(?:--force(?:[=\s-]|$)|--mirror\b|(?:^|\s)-[a-z]*f[a-z]*(?=\s|$)|\s\+)/i;
const writeAction = /(?:>|(?:^|[\s;|&])(?:rm|mv|cp|tee|touch|truncate|sed|perl|python\w*|node|del|erase|mkdir|rmdir|(?:set|add|clear|remove|move|copy|rename|new)-item|(?:set|add|clear)-content|out-file|apply_patch)\b|write|appendfile|delete|rename|unlink)/i;

function guard(event) {
  const input = event?.tool_input;
  if (!input) return;
  const name = String(event.tool_name ?? '');
  const content = JSON.stringify(input).replace(/\\+/g, '/');
  const command = typeof input === 'string' ? input : input.command ?? input.cmd ?? '';
  if (forcePush.test(command) || forcePush.test(content)) return 'Force pushes are blocked.';
  const gate = /^node[ \t]+scripts[\\/]flow\.mjs(?:[ \t]+(?:[^\s;&|<>$'"`()]+|'[^'\r\n]*'|"[^"\r\n$`]*"))*$/i;
  const editing = /patch|edit|write|delete|move|rename|create|replace|append|remove/i.test(name) ||
    input.patch || input.edits || /[*]{3} (?:Update|Add|Delete|Move)/.test(content);
  if (!editing && gate.test(command.trim()) && !/[;&|<>\r\n`]/.test(command)) return;
  if (!protectedPath.test(content)) return;
  if (editing || writeAction.test(command)) {
    return 'Use node scripts/flow.mjs for shared state changes.';
  }
}

try {
  const reason = guard(JSON.parse(readFileSync(0, 'utf8')));
  if (reason) {
    console.log(JSON.stringify({ hookSpecificOutput: {
      hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason
    } }));
  }
} catch {
  // Malformed input has no reliable tool or target information.
}
