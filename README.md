# MenuSafe

MenuSafe helps small UK takeaways compare allergen claims on website and delivery menus with their recipe records. It shows the source rows behind each difference and lets an owner approve corrections to downloadable copies.

![Fictional Butter Beans comparison with delivery line 5 and recipe lines 8 and 9 open](docs/screenshot.png)

## Run it

Install Git and Node.js 22 with npm. Use a terminal on Windows, macOS or Linux.

```sh
git clone https://github.com/vikramvikraanth/menusafe.git
cd menusafe
npm ci
npm run dev -- --host 127.0.0.1 --port 4280 --strictPort
```

Open [http://127.0.0.1:4280/menusafe/](http://127.0.0.1:4280/menusafe/). If Windows PowerShell blocks npm.ps1, use `npm.cmd` and `npx.cmd` in place of `npm` and `npx`.

## One-minute demo

1. Choose **Load demo**. Each menu has three differences and one dish to review.
2. Open **Butter Beans** in the delivery menu. Line 5 omits milk. Recipe line 8 lists milk in butter. Line 9 shows the beans.
3. Read the proposed edit. Enter a fictional name such as **Sam** and a reason such as **Butter added to sauce**. Choose **Approve correction**.
4. Download **delivery.csv** and **history.csv**. The delivery copy now lists milk and the history records the decision. The website already listed milk.
5. Select **Needs review** under Status. The salad dressing has an incomplete assessment. Open the row to see what needs fixing.

For your own fictional files, see the [CSV and review guide](docs/guide.md).

## Try it with sample files

Choose a folder and follow the [sample file guide](mock-up-data/README.md) to compare its three CSVs.

| Folder | What it shows | Expected result |
| --- | --- | --- |
| 1-all-matching | Warnings and sulphites at 10 mg/kg | 130 matches per menu |
| 2-differences | All six difference types | 4 website differences, 3 delivery differences |
| 3-missing-information | Incomplete records and ambiguous rows | 3 dishes to review per menu, 1 delivery difference |

## What it checks

MenuSafe joins records by dish ID and compares each menu independently with the combined ingredient evidence. Fixed rules distinguish **Contains**, **May contain** and **Not declared** across the [UK 14 allergen groups](docs/allergen-sources.md). Missing or conflicting evidence gives **Needs review** and blocks the affected edits. Weakening a warning requires both supplier and kitchen checks.

## Limits

The current app covers UK records only. A match means the supplied records agree. MenuSafe never declares food safe and cannot replace supplier or kitchen checks. Use fictional data only.

## Privacy

The browser reads files locally and keeps decisions in memory. MenuSafe sends no file data to a server. Download your copies before refreshing or closing the tab.

## Tests

Stop the development server with Ctrl+C. Install Chromium once, then run the flow and unit tests, strict TypeScript check, production build and browser tests.

```sh
npx playwright install chromium
npm test
npm run build
npm run test:e2e
node scripts/flow.mjs check
```

Playwright starts a local preview on port 4173 and runs Chromium with axe. See the [browser review](review/browser.md) for results and outstanding manual checks.

## Project structure

- [src/](src/) contains the React interface, fictional demo, CSV parser and pure TypeScript rules, comparisons, decisions and exports.
- [mock-up-data/](mock-up-data/) contains three fictional takeaways and expected results.
- [test/](test/) contains Vitest cases and dependency-free Node flow tests. [e2e/](e2e/) covers browser workflows.
- [scripts/](scripts/) implements the task gate. [tasks/](tasks/) holds task definitions and state.
- `dist/` contains the static build. Serve it under `/menusafe/` with `index.html` as the entry point.

## Tracking work

[AGENTS.md](AGENTS.md) sets the project rules. [The workflow](docs/WORKFLOW.md) explains claims, verification and evidence. See [progress](PROGRESS.md) and the [run log](evidence/runs.jsonl).

## Design

Read the [product brief](PRODUCT.md), [interface design](DESIGN.md), [architecture](docs/HLD.md) and [data contract](docs/contract.md).

See the [requirements and tests](docs/requirements.md) and [comparison with related projects](docs/comparison.md).

## Licence

MenuSafe uses the [MIT licence](LICENSE). Copyright © 2026 vikramvikraanth.
The bundled skills in `.agents/skills` keep their own licences.

- [playwright-automation/LICENSE](.agents/skills/playwright-automation/LICENSE) and [accessibility-testing/LICENSE](.agents/skills/accessibility-testing/LICENSE) contain their MIT terms.
- [impeccable/LICENSE](.agents/skills/impeccable/LICENSE) contains its Apache 2.0 terms.
