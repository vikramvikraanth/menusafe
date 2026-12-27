# MenuSafe high-level design

**Revised on 28 December 2026. Owner approval pending.** Build requires explicit approval of this revision. Behaviour, deployment and test outcomes remain unverified.

## Problem and goals

A small UK takeaway changes a sauce. Staff update the website but miss the delivery listing. Which claim needs correcting, and why?

Existing products already recalculate allergens from recipes. MenuSafe checks two published snapshots against the same evidence, shows source rows and lets owners approve individual corrections. This distinction comes from the brief. Market uniqueness is unverified.

Use fictional data only. Exclude login, payments, photo scanning, live delivery connections, automatic publishing and native mobile apps. The tool cannot inspect kitchens, certify compliance or establish that a dish is safe.

## One dish from import to download

1. Keep the UK default. Load the fictional demo in one click or choose three UTF-8 files (recipes.csv, website.csv and delivery.csv).
2. Open dish B07, Butter Beans. Recipes row 8 records butter containing milk. Row 9 records beans. Both have complete evidence. Website row 3 declares milk. Delivery row 5 explicitly lists no allergens.
3. The website matches. Open the delivery omission to compare row 5 with both ingredient rows. Preview “Not declared” changing to “Contains milk”.
4. The owner enters alias DemoOwner and reason “Butter added to sauce”, then approves that correction. Download website.csv unchanged, delivery.csv with milk on row 5 and history.csv recording the decision. Revoking before download restores the original claim.

## Architecture and boundaries

```mermaid
flowchart LR
  Host[Static HTTPS host] -->|App and fictional demo| UI
  subgraph Browser
    UI[Accessible interface] <--> Session[Session controller]
    Session --> CSV[CSV reader and writer]
    Session --> Core[Matcher and comparator]
    Core --> Rules[Versioned rule tables]
    Session --> Log[Approval history]
  end
```

The React interface displays evidence and collects decisions. The controller owns immutable inputs, current results and the approval log in memory. Papa Parse handles CSV syntax. Offer three blank CSV templates, one per input, each with the exact header and one fictional example row. The importer retains original cells and physical starting lines, including for quoted multiline records. Pure TypeScript functions match dishes and compare claims using fixed rules. AI never decides allergens. The host serves assets only.

## Data flow

```mermaid
flowchart TD
  Files[Three CSVs] --> Parse[Validate and retain rows]
  Parse --> Join[Join by dish ID]
  Join -->|Recipe rows| Evidence[Aggregate ingredient evidence]
  Join -->|Menu claims| Compare
  Evidence --> Compare[Compare each channel]
  Parse -->|Incomplete| Review[Needs review]
  Join -->|Ambiguous| Review
  Evidence -->|Unknown| Review
  Compare -->|Discrepancy| Owner[Owner decision]
  Owner --> History[Decision log]
  History -->|Current approvals| Merge[Apply to copies]
  Parse -->|Original menus| Merge
  Merge --> Guard[CSV export checks]
  Guard --> Menus[Two menu downloads]
  History --> Guard
  Guard --> Audit[History download]
```

### Records and identity

Keep each record’s file, original cells and starting line (header on line 1). A recipe groups ingredient rows by dish ID and name. Each ingredient has a unique ID within the dish, a name, source reference, declared allergens, assessed precautions and completeness flag. Include finished-dish measurements and units when relevant.

Each menu supplies one row per dish with ID, display name, contains list and precaution list. Join by exact case-sensitive ID after trimming outer spaces. Conflicting recipe names, duplicate ingredient keys or duplicate channel IDs make the match ambiguous. Never guess by name. Show candidate rows or identify the missing counterpart and request corrected files.

A finding records input revision, rules version, channel, dish, allergen, observed and expected states, reason and all supporting rows. An approval references one finding and its precise proposed edit.

## Rules and findings

Lists verified on 27 December 2026 against the [Food Standards Agency](https://www.gov.uk/government/publications/allergen-guidance-for-food-businesses/allergen-guidance-for-food-businesses) and [FSSAI regulation 5(14)](https://fssai.gov.in/docs/food-law/regulations/Comp_Labelling_Display_Version_IX_04_12_2026.pdf#page=19). See [source notes](allergen-sources.md) for scope and exceptions.

**UK 14.** Celery, gluten-containing cereals, crustaceans, eggs, fish, lupin, milk, molluscs, mustard, peanuts, sesame, soybeans, sulphur dioxide and sulphites, and specified tree nuts. Retain the particular cereal and nut. The [UK rule](https://www.legislation.gov.uk/eur/2011/1169/annex/II/division/12?view=plain) applies above 10 mg/kg or 10 mg/L of total SO₂ in finished food.

**Optional India.** Named gluten-containing cereals, crustaceans, milk, eggs, fish, peanuts and tree nuts grouped as Nut, soybeans and sulphite at or above 10 mg/kg. Preserve declarations outside the selected list.

Compare each allergen per channel against the combined recipe evidence. **Contains** means documented ingredient presence meeting applicable thresholds. **May contain** requires explicit assessed cross-contact evidence without confirmed presence. **Not declared** means neither appears in complete lists. Use the literal `NONE` for empty lists. Silence cannot prove absence.

**Unknown** takes priority. Missing files, rows, required values or assessments, conflicting claims, uncertain exemptions, ambiguous joins and unrecognised ingredients always give **Needs review**. Recipe gaps affect both channels. A missing menu row affects that channel. Block corrections for affected rows, retain known evidence and show how to resolve the gap. The interface never calls a dish safe.

| Recipe evidence | Menu contains | Menu may contain | Menu not declared |
| --- | --- | --- | --- |
| Contains | Match | Understated presence | Omission |
| May contain | Overstated presence | Match | Missing precaution |
| Not declared | Possible over-declaration | Unsupported precaution | Match |

A match means agreement with supplied records only. Propose the recipe state for each discrepancy. Require supplier and kitchen checks before weakening any statement. Uncertainty returns the item to review.

## Decisions and export

Never preselect edits. Append each approval or revocation with fictional alias, timestamp, reason, finding key, channel, row and before/after values. Identity is self-reported. History is append-only for this session. Replacing inputs or switching profiles invalidates approvals, records the reset and recalculates. Apply only active edits, preserving unapproved claims and showing unresolved counts before download.

On import, warn about formula-like filenames and cells, including headers. Show the offending locations immediately and keep blocking affected downloads. Quote every CSV cell and double embedded quotes. Check all cells including headers and history for tab, CR, LF, `=`, `+`, `-` or `@` at the start or after whitespace. Include full-width equivalents. Reject invalid decision text before logging it. [Spreadsheet formula injection](https://community.owasp.org/attacks/CSV_Injection)

**Recommendation.** Block the affected download and identify each offending file, row and field for correction and reimport. This preserves exact values in every delivered file, but a legitimate name such as “- Mild sauce” can block a whole menu. Prefixing affected cells with an apostrophe and showing a notice would let the owner download the menu. A delivery importer could retain the apostrophe as data, and spreadsheet software may alter the escape on resave. Keep the block until the owner confirms how the destination handles escaped values.

## Engineering choices

- **Website.** Use React 19 and strict TypeScript with Vite. Keep rules independent of React. Use local component state and native controls. Exclude a backend, database, login, Next.js, state library and UI kit.
- **Scaffold.** Pin react and react-dom 19.3.1, typescript 7.1.2, vite 8.4.6, @vitejs/plugin-react 6.4.0, papaparse 5.7.2, vitest 5.1.2, @playwright/test 1.66.1 and @axe-core/playwright 4.14.1. Commit the lockfile at scaffold. Flow scripts use Node 22 ES modules with zero npm dependencies.
- **Static output.** Set Vite base to `/menusafe/` and publish `dist/` to GitHub Pages.
- **GitHub Pages.** [GitHub Free supports public repositories](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) without a paid plan. Publish only static assets for this [noncommercial demo](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). A rented server adds maintenance.
- **CI.** On Windows and Linux run `npm ci`, Node flow tests and gate check, Vitest, strict type checking, Vite build and Playwright Chromium with axe against the built site.

## Privacy, access and recovery

No uploads, analytics or persistent browser storage. Render cells as text. Warn before discarding session history. Reject malformed files and those over 2 MiB (proposed limit). Show Needs review, filename, line where available and a recovery action. Disable stale exports. Provide keyboard controls, visible focus, labelled fields, announced errors and high-contrast text alongside colour.

## Tests by risk

- **Wrong inference.** Exercise every group, multiple allergens, both profiles and concentrations below, at and above 10 mg/kg.
- **False matches.** Remove each required field, duplicate keys and run every matrix cell in both channels. Verify row evidence, blocked approvals for unknowns and absence of safety verdicts.
- **Corruption.** Round-trip BOM, CRLF, quotes, commas and multiline cells. Reject malformed rows. Try formula prefixes in every download.
- **Lost control.** Use Playwright to replay the example, revoke, reimport and switch profiles. Compare downloads, inspect network requests for leaks and repeat by keyboard at 320 px. Use role and label locators and verify visible outcomes after each action.
- **Accessibility.** Check the expected URL and app readiness before running axe on import, errors, findings, approval and downloads. Attach WCAG 2.2 AA scan results and fail on empty scans or violations. Manually verify focus order, visible focus, contrast, keyboard controls and screen reader announcements.

## Four days and owner questions

- **Day 1, 28 December 2026.** Verify setup, vault and sources. Confirm dates in parallel. Obtain explicit HLD approval before the contract, scaffold, UK rules and CSV parsing.
- **Day 2, 29 December.** Compare channels, build the browser interface, approvals and exports, and test missing data end to end. Add India support if time permits.
- **Day 3, 30 December.** Run browser and accessibility checks, review, fix findings, write the guide, configure CI and verify the scheduled check. Invite owners and compare review efforts if time permits.
- **Day 4, 31 December.** Publish, deploy, smoke-test, release, record the demo and assemble the evidence pack. Submit only with confirmed dates and organiser evidence.

Reserve 1–2 January 2027 for overruns. Cut should tasks first.

- **Schedule risk.** What are the workshop date and official deadline? Confirm organiser source and timezone. Keep 31 December internal until verified.
- **Input assumption.** Can all files share IDs and explicit empty markers? Require both in templates.
- **Scope risk.** What should slip first? Defer optional India support before cutting UK evidence or approval tests.
- **Export.** Keep the block or escape flagged cells with a visible notice? Which importers must preserve the exact values?
- **Decision.** Approve this revision for Build? Confirm the matching and warning rules first, then record explicit dated approval separately.
