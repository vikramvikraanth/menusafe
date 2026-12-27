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
  stay null. Use `evidence report` for coverage.
- Use `done <id> --token <t>`. For tasks without commands add
  `--manual-evidence <reference>`. Verification runs outside the lock.
  The gate checks the lease and fingerprint again before completion.
  `check` flags stale completions. Reopen deliberately. `progress` regenerates
  the status table from the committed task definitions and state.

## Memory and decisions

- `remember --task <id> --title <title> --text <lesson>` lasts 24 hours by
  default. Override with `--minutes`. Use `promote <memory-id> --task <id>
  --source <reference>` to keep it. `recall <query>` includes direct neighbours.
- Use `link <from> --to <id> --type supports` or `supersede <old> --to <new>`.
  Other relationship types include `depends_on`, `relates_to`, `constrains`,
  `derived_from` and `supersedes`. Keep secrets out of both stores.
- Use `decision request --title <title> --question <question> --options <choices>`,
  `decision list`, `decision answer <id> --by <name> --text <advice>` and
  `decision accept <id> --reason <outcome>`. Acceptance retains the advisers.

## Parallel work

Use one checkout with path claims, or one worktree per session on the same
machine. Set `FLOW_ROOT` to the same absolute main checkout in every worktree.
The gate reads shared definitions and state there. Linked worktrees verify and
fingerprint their local files. Integrate those files before dependent work and
run `check` in the main checkout. The lock recovers dead local process owners.

The hook is a guard rail, not a security boundary. It checks visible tool
arguments for direct edits and force pushes. Computed paths, aliases and
indirect writes can bypass it.
