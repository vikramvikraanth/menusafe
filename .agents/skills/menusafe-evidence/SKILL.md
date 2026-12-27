---
name: menusafe-evidence
description: Record observed MenuSafe runs and report contest coverage by stage.
---

Use node scripts/flow.mjs evidence add with --task and the observed --model,
--effort, --reason, --capabilities (comma separated), --result and --session-id.
Pass --tokens only for a known count. Omit unknown fields. Record failed runs too.
Use evidence report to check stage coverage. Cite actual artifacts in the pack.
