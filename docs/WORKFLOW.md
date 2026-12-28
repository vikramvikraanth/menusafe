# MenuSafe workflow

Run `node scripts/flow.mjs` from the checkout root. Append `--json` for
machine-readable output. Errors exit nonzero. Use the gate for shared state.

```mermaid
flowchart LR
  A[Status and recall] --> B[Next and claim]
  B --> C[Work in claimed paths]
  C --> D[Test and record evidence]
  D --> E[Done]
  E -->|Verification fails| C
  E -->|Success| F[Promote lessons]
  C -->|Needs advice| G[Request decision and block]
  G -->|Accepted and reopened| B
```

## Session

- Read `status`, `recall <query>` and `next`. Claim with `claim <id> --agent <name>`.
  Keep the token private. Leases default to 45 minutes. Set `FLOW_LEASE_MINUTES`
  or pass `--minutes` on claim or heartbeat. Expiry is Unix milliseconds.
- Use `heartbeat <id> --token <t>` before expiry. Use `release` with the same
  arguments to relinquish work. Use `block` with an additional `--reason <text>`
  when waiting. Reopen with `reopen <id> --reason <text>`.
- Run the task tests and record the observed run with `evidence add --task <id>`.
  Supply known values with `--model`, `--effort`, `--reason`, `--capabilities`
  (comma separated), `--result`, `--session-id` and `--tokens`. Omitted values
  stay null. Supply exact model IDs and keep secrets out of all fields.
  Use `evidence correct <id> --model <exact-id> --effort <effort> --session-id <id>
  --reason <source>` to append a correction. Use the original timestamp for
  legacy runs. Use `--run-reason` to correct the original rationale. Every new run requires `--reason`. Supply only fields that need correction. The report applies
  corrections in order and counts each original once. Record shared session
  token totals once across its tasks.
- Use `done <id> --token <t>`. For tasks without commands add
  `--manual-evidence <reference>`. Verification runs outside the lock.
  The gate checks the lease and fingerprint again before completion.
  Repeat `done <id>` without a token for a current completion. Stale completions
  require reopening. `check` exits 1 for stale tasks and 0 for a clean checkout.
  `progress` regenerates
  the status table from the committed task definitions and state.

## Resume stopped work

Run `node scripts/flow.mjs stopped` to list expired and released work.
Status shows the number of claims and the last stop reason. Expiry appears
when you read status. The next claim saves it. Follow the resume line and
check the changes and evidence before continuing. Each claim gets a new token.

## Pull requests

Create a branch from main for the task. Run its checks and the flow gate.
Open a pull request with the task ID, changes, results, model and effort.
Review the diff and address findings. Merge after approval and passing CI.

## Memory and decisions

- Update an open risk in place with `risk <id> --body <text> --source <reference>`.
  This preserves its ID, status and links.
- `remember --task <id> --title <title> --text <lesson>` lasts 24 hours by
  default. Override with `--minutes`. Use `promote <memory-id> --task <id>
  --source <reference>` to keep it. `recall <query>` includes direct neighbours.
- Use `link <from> --to <id> --type supports` or `supersede <old> --to <new>`.
  Other relationship types include `depends_on`, `relates_to`, `constrains`,
  `derived_from` and `supersedes`. Keep secrets out of both stores.
- Use `decision request --title <title> --question <question> --options <choices>`,
  `decision list`, `decision answer <id> --by <name> --text <advice>` and
  `decision accept <id> --reason <outcome>`. Acceptance retains the advisers.

## Shared Markdown vault

Open `brain/` as an Obsidian vault. Each note has one idea and a filename
matching its unique ID. Search before starting a task. Add a sourced lesson
afterwards only when it would change future work.

```powershell
node scripts/flow.mjs brain search workflow
node scripts/flow.mjs brain capture "Review the session guide"
node scripts/flow.mjs brain add workflow --type source --title "Session workflow" --source docs/WORKFLOW.md --tags flow,session --body "The workflow guide covers leases, evidence, memory and parallel work. See [[graph:stages]] for the lifecycle."
node scripts/flow.mjs brain links workflow
node scripts/flow.mjs brain index
node scripts/flow.mjs brain check
```

Use `source`, `insight`, `lesson` or `question` with a source reference.
The ID defaults to a slug of the title. Use `--private` for any note naming
someone or containing owner conversations. Captures always go to the ignored
private inbox. Review public text for names before sharing. Search and recall
include private results. Keep those results local.

Use `[[note-id]]` for notes and `[[graph:id]]` for graph records. Keep decisions,
constraints and risks in `memory/graph.json` alone. Flow resolves graph links.
Regenerate the public index after edits. Both checks flag likely secrets and
contact details, including in private notes.

## Parallel work

Use one checkout with path claims, or one worktree per session on the same
machine. Set `FLOW_ROOT` to the same absolute main checkout in every worktree.
The gate reads shared definitions and state there. Linked worktrees verify and
fingerprint their local files. Integrate those files before dependent work and
run `check` in the main checkout. The lock recovers dead local process owners.

CI checks the same fingerprints as local runs. Git uses LF for text files on
both platforms so checkout line endings agree. Keep claimed artifacts in the
public checkout. Private notes and Obsidian settings are excluded from vault
fingerprints. If a claimed artifact is ignored, CI sees it as missing and fails
the check. Use a public redacted reference for private evidence and reverify
the task. CI runs flow checks before scaffolding and adds the website suite
when the lockfile exists. Use Node CLI entry points in verify arrays because
Windows cannot launch npm or npx command scripts without a shell.

The hook is a guard rail, not a security boundary. It checks visible tool
arguments for direct edits and force pushes. Computed paths, aliases and
indirect writes can bypass it.
