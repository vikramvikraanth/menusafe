---
name: menusafe-evidence
description: Use when recording a MenuSafe task run, including a failure, or checking evidence coverage by stage.
---

# Record one entry per task run

Record each run once, including failures and subsequent retries. Group all
verification commands for one run in the same entry. Include the session ID
even when several runs share a session. Never combine separate sessions.

## Identify the session

Read the current session's status display or its own log under `~/.codex/sessions/`.
Match the session ID before reading metadata. In a JSONL log, look for
`session_meta` → `payload.id` and the relevant `turn_context` → `payload.model`
and `payload.effort`. Never choose a log solely because it is the newest.

Copy the **exact model ID and reasoning effort** used for the run. Never enter
a family name such as `GPT-6`, a task suggestion, a configured default or a guess.
If a field remains unknown after checking both sources, omit its flag and say
which field was unavailable in the run summary. The gate leaves omitted fields null.
Keep raw logs, names, owner conversations and lease tokens out of evidence.

## Append and verify

From the checkout root, replace placeholders with observed values and remove
any unknown flag together with its value.

```text
node scripts/flow.mjs evidence add --task <id> --session-id "<session-id>" --model "<exact-model-id>" --effort "<effort>" --reason "<choice reason>" --capabilities "<comma-separated capabilities>" --result "<observed outcome>" --tokens <count>
```

Give the actual reason for the model and effort choice when known. Include
only capabilities used and an observed token count attributable to this run.
Describe the checks, outcome and artifact reference or specific failure.
Record what passed before `done` without claiming completion prematurely.

Check the returned entry against the run. If the write outcome is unclear,
inspect `evidence/runs.jsonl` for the task, session and run before retrying.
Never edit that file directly. Use `node scripts/flow.mjs evidence report`
to check stage coverage. Cite actual runs and artifacts in the contest pack.
