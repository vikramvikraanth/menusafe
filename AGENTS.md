# MenuSafe

Solo contest entry. Ask the owner to confirm the workshop date and official
deadline on day 1. Keep [[graph:deadline]] open while unconfirmed. Build in parallel.
Work from 28 to 31 December 2026. Reserve 1 and 2 January 2027 for overruns.
Cut should tasks first. Require explicit owner approval of the HLD before Build.
Use only fictional data. Compare website and delivery CSV claims with recipe evidence
for small UK takeaways. Show the source rows for each discrepancy.
Fixed rules derive allergens. AI never decides them. Missing data always gives
“Needs review” and never “safe”. The owner approves every correction.
Start with the UK 14 allergens. Offer India FSSAI as an option.
Exclude login, payments, photo scanning, live delivery connections and mobile apps.
Use Node 22 ES modules with zero npm dependencies for flow. Support Windows and Linux.
The website uses React 19, strict TypeScript, Vite and Papa Parse. Keep rules pure
TypeScript without React imports. Pin the versions in docs/HLD.md at scaffold.
Publish static output to GitHub Pages under /menusafe/. Exclude a backend,
database, Next.js, state library and UI kit.

Day 1 covers approval, contract, scaffold, UK rules and CSV. Day 2 covers comparison,
browser, approvals, exports and missing data tests. Day 3 covers review, fixes, guide,
CI, scheduling, Playwright Chromium, axe and manual accessibility checks. Day 4
covers release and submission. Confirm both dates with organiser evidence before submission.

Product code follows menusafe-solid. Add no extra layers solely to satisfy a principle.

Use menusafe-task-loop for task selection and leases, menusafe-evidence for every
run and correction, and menusafe-allergen-rules for rules, matching, comparison,
approval and exports. Use playwright-automation for browser tests and
accessibility-testing for axe, keyboard and screen reader checks.

## Automatic skill selection

Choose skills automatically from the task's `skills` and skill descriptions.
For requests outside the task list, match the request to the descriptions.
Read selected skills before working. Never ask the owner to choose a skill.
State which skills you used in one line and record them in evidence capabilities.
If none fit, continue without a skill and say so. AGENTS.md takes precedence
overall. Among skills, menusafe-allergen-rules governs allergen behaviour.

## Session loop

Use `node scripts/flow.mjs` before each command below. Use `--json` for automation.
All shared state changes go through this gate.

1. Run `status`, `recall <query>` and `next`. Read the task acceptance and verify arrays.
   Run `brain search <query>` for the task before starting. Keep private hits out of public output.
2. Run `claim <id> --agent <name>`. Keep the token private. Work only in claimed paths.
3. Renew with `heartbeat <id> --token <t>` before expiry. Stop work if the lease expires.
4. Run the listed tests. Capture actual results with `evidence add --task <id>` and
   observed fields. Omit unknowns. Record failures as well as successes.
5. Run `done <id> --token <t>`. For manual tasks supply `--manual-evidence <text>`
   with the real confirmation or artifact reference. Use `release` to relinquish work.
6. Use `remember --task <id> --title <title> --text <lesson>` and
   `promote <memory-id> --task <id> --source <reference>` for durable lessons.
7. Run `check` after integration. Reopen stale tasks explicitly with a reason.
   After finishing, use `brain add --type lesson` only for sourced lessons that change future work.
   Keep raw captures, owner conversations and names in `brain/private/`. Use
   `[[graph:<id>]]` for decisions, constraints and risks. See docs/WORKFLOW.md.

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
