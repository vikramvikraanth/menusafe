# MenuSafe

**Setup only.** MenuSafe is planned for small UK takeaways comparing website and
delivery menu allergen claims with recipe CSVs. The product will show the rows
behind each discrepancy, flag missing data as “Needs review” and require owner
approval for every correction. The CSV importer, rules and report are future work.

The orchestration gate, 10-day plan, memory graph and tests are ready. The first
task is to confirm the workshop date and submission deadline. The plan uses
relative days. The evidence log starts empty.

## Run with Node 22

```powershell
node --test
node scripts/flow.mjs status
node scripts/flow.mjs next --json
node scripts/flow.mjs recall deadline
node scripts/flow.mjs check
node scripts/flow.mjs evidence report
```

There are no npm dependencies. Use [the workflow](docs/WORKFLOW.md) for the
session loop and [progress](PROGRESS.md) for the current plan.

The Codex files are staged. Move the contents of `_staging/codex/` into
`.codex/` and `_staging/agents/` into `.agents/` unchanged to install them.
Review and trust the hook in Codex before relying on it.
