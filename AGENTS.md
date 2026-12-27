# MenuSafe

Solo contest entry. The workshop date and deadline need confirmation first.
Use only fictional data. Compare website and delivery CSV claims with recipe evidence
for small UK takeaways. Show the source rows for each discrepancy.
Fixed rules derive allergens. AI never decides them. Missing data always gives
“Needs review” and never “safe”. The owner approves every correction.
Start with the UK 14 allergens. Offer India FSSAI as an option.
Exclude login, payments, photo scanning, live delivery connections and mobile apps.
Use Node 22 ES modules with zero npm dependencies. Support Windows and Linux.

## Session loop

Use `node scripts/flow.mjs` before each command below. Use `--json` for automation.
All shared state changes go through this gate.

1. Run `status`, `recall <query>` and `next`. Read the task acceptance and verify arrays.
2. Run `claim <id> --agent <name>`. Keep the token private. Work only in claimed paths.
3. Renew with `heartbeat <id> --token <t>` before expiry. Stop work if the lease expires.
4. Run the listed tests. Capture actual results with `evidence add --task <id>` and
   observed fields. Omit unknowns. Record failures as well as successes.
5. Run `done <id> --token <t>`. For manual tasks supply `--manual-evidence <text>`
   with the real confirmation or artifact reference. Use `release` to relinquish work.
6. Use `remember --task <id> --title <title> --text <lesson>` and
   `promote <memory-id> --task <id> --source <reference>` for durable lessons.
7. Run `check` after integration. Reopen stale tasks explicitly with a reason.

For parallel sessions use one git worktree per session and set FLOW_ROOT to the
same absolute coordination checkout for every session. Otherwise use one checkout
with path claims. Integrate the claimed files into the shared checkout before
dependent work. Read-only reviewers return findings to the claiming session.

Request a decision when a rule, scope, deadline, owner preference or conflicting
source needs human judgment. Use `decision request --title <title> --question <question>
--options <choices>` and `block <id> --token <t> --reason <request-id>`.
Record actual advice with `decision answer` and the agreed outcome with
`decision accept`. Reopen the task when resolved.

## Model and effort

Use the task suggestion as a starting point. Choose gpt-6-luna for focused
recording, gpt-6.1-terra for fast summaries, gpt-6.2-sol for everyday coding
and gpt-6.3-astra for difficult rule boundaries. Use low effort for routine
work, medium for implementation and high for complex review. Record the actual
choice and reason. For the effort comparison hold the prompt, snapshot and
model fixed across fresh sessions. See docs/WORKFLOW.md for command examples.
