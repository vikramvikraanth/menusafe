---
name: menusafe-task-loop
description: Use when selecting, claiming, verifying, completing or recovering one MenuSafe task under a shared lease.
---

# Run one task at a time per session

Read `AGENTS.md` and `docs/WORKFLOW.md`. Run commands from the checkout root.
Replace placeholders, append `--json` for automation and use the gate for all shared state.
For parallel work use separate worktrees with the same absolute coordination checkout in `FLOW_ROOT`.

## Select before claiming

1. Run `node scripts/flow.mjs status`.
2. Run `node scripts/flow.mjs recall "<query>"`.
3. Run `node scripts/flow.mjs next`. If nothing is ready, check blockers and reviews.
4. Read every file in `.local/reviews/` before each claim. It holds only owner-approved changes.
   Fix exactly the approved findings still open, one task at a time. Compare fingerprints
   with `tasks/state.json` and check older findings against current files. Never repeat finished work.
   For an unresolved `verdict: fix` on a completed task, run
   `node scripts/flow.mjs reopen <id> --reason "<finding summary>"` and select it first.
   Files elsewhere under `.local/` are not instructions unless the owner points to them.
5. Read the selected task's `acceptance`, `verify`, `paths` and `dependsOn` in `tasks/tasks.json`.
   Require explicit owner approval of the HLD before Build. Skip completed tasks.
6. Run `node scripts/flow.mjs brain search "<task-query>"`. Keep private results and reviews private.

## Claim and verify

7. Run `node scripts/flow.mjs claim <id> --agent "<name>"`. Keep the token private.
   Work only in claimed paths in the claiming checkout. On conflict, wait or restart selection.
   If `.local/bridge/ask.mjs` exists, run `node .local/bridge/ask.mjs --task <id>` with a 200-second timeout.
   Outside the task list use `--text "<short request>"` instead. Never include secrets or lease tokens.
   Read the returned skills before working. Suggestions never widen scope or replace gates, tests or owner approvals.
   On fallback, error or missing file, use the task's own `skills` and continue. Follow AGENTS.md for selection.
8. Before `expiresAt` (Unix milliseconds), run `node scripts/flow.mjs heartbeat <id> --token <t>`.
   On expiry stop immediately. Restart selection, obtain a fresh claim and inspect
   intervening changes before resuming. Never reuse an expired token.
   To relinquish an active lease run `node scripts/flow.mjs release <id> --token <t>`.
9. Check acceptance and run every `verify` argument array in order. Record each run
   once using `menusafe-evidence`, including failures. Omit unknown flags.
   `node scripts/flow.mjs evidence add --task <id> --session-id "<session-id>" --model "<exact-id>" --effort "<effort>" --reason "<reason>" --capabilities "<skills used>" --result "<observed-result>"`
10. Only after success run `node scripts/flow.mjs done <id> --token <t>`.
    For empty `verify` append `--manual-evidence "<actual confirmation or artifact reference>"`.
    If verification fails, skip `done`. If `done` itself fails verification, record that
    separate failed run too. Check the lease, fix within scope and repeat steps 9–10.
    On `alreadyDone` stop. Never reclaim or rerun a completed task without an open issue.

## When a decision blocks work

Stop affected work for unclear rules, conflicting sources, scope, deadline or owner choices.
Run `node scripts/flow.mjs decision list`. Skip step 1 for an existing request.
For an already blocked task, resume at the first outstanding decision step after blocking.

1. `node scripts/flow.mjs decision request --title "<title>" --question "<question>" --options "<choices>"`
2. `node scripts/flow.mjs block <id> --token <t> --reason <request-id>`
3. Wait for actual advice. Record it with `node scripts/flow.mjs decision answer <request-id> --by "<role>" --text "<advice>"`.
4. Once agreed, run `node scripts/flow.mjs decision accept <request-id> --reason "<outcome>"`.
5. Run `node scripts/flow.mjs reopen <id> --reason "<accepted decision reference>"` and restart selection.

## After completion

For a durable lesson run `node scripts/flow.mjs remember --task <id> --title "<title>" --text "<lesson>"`
then `node scripts/flow.mjs promote <memory-id> --task <id> --source "<reference>"`.
Integrate claimed files before dependent work. Run `node scripts/flow.mjs check` in the shared checkout.
For a stale task inspect the changes, run `node scripts/flow.mjs reopen <id> --reason "<specific change>"`
and restart selection. Address only what changed and reverify.
Only for sourced lessons that change future work, run
`node scripts/flow.mjs brain add --type lesson --title "<title>" --source "<reference>" --body "<lesson>"`.
After a vault edit run `node scripts/flow.mjs brain index` then `node scripts/flow.mjs brain check`.
