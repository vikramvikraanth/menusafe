# MenuSafe

**Setup only.** MenuSafe is planned for small UK takeaways comparing website and
delivery menu allergen claims with recipe CSVs. The product will show the rows
behind each discrepancy, flag missing data as “Needs review” and require owner
approval for every correction. The CSV importer, rules and report are future work.

The four-day plan runs from 28 to 31 December 2026. Days 5 and 6
(1 and 2 January 2027) are buffer only. Cut should tasks first.
The owner checks the workshop date and official deadline on day 1.
Both remain unconfirmed. Development can proceed once the owner approves the HLD.

## Run with Node 22

```powershell
node --test test/flow/flow.test.mjs
node scripts/flow.mjs status
node scripts/flow.mjs next --json
node scripts/flow.mjs recall deadline
node scripts/flow.mjs check
node scripts/flow.mjs evidence report
```

Flow has zero npm dependencies. Use [the workflow](docs/WORKFLOW.md) for the
session loop and [progress](PROGRESS.md) for the current plan.

## Website plan

The [design](docs/HLD.md) specifies React 19, strict TypeScript, Vite, Papa Parse
and pure TypeScript rules. Publish static output to GitHub Pages under `/menusafe/`.
The scaffold will pin versions. CI will use `npm ci`, flow tests, Vitest, type
checking, a production build and Playwright Chromium with axe.

- 28 December. Confirm dates, review the design and seek approval. After approval,
  define the contract, scaffold the site and test UK rules and CSV parsing.
- 29 December. Compare both channels, build the interface, approvals and exports,
  then test incomplete data.
- 30 December. Run browser, accessibility and manual checks, review and fix findings,
  write the guide, configure CI and verify the scheduled check.
- 31 December. Publish, deploy, smoke-test, release, record the demo and assemble
  evidence. Submission requires both confirmed dates, timezone and organiser source.

The Codex configuration and MenuSafe skills are installed. Review and trust
the hook in Codex before relying on it.
