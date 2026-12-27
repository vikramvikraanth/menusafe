# MenuSafe low-level design

## 1. Module split

This contract implements the [HLD](HLD.md) approved on 28 December 2026 (Git blob `2d75a458a59dfa4f306bd7757d47a02b79e68687`). The approval record lives in the workflow. All paths below are relative to `src/`.

| Module | Files | Owns | Boundary test |
| --- | --- | --- | --- |
| M1 CSV | csv.ts | Decode, parse, retain raw cells, validate shape and locate problems | A quoted newline shifts the next physical line |
| M2 Rules | rules.ts | UK profile, evidence aggregation and group states | Incomplete evidence retains known presence |
| M3 Jurisdiction | jurisdiction.ts, india.ts | Profile selection and optional India mapping | Switching profiles invalidates previous decisions |
| M4 Comparison | compare.ts | Exact joins, independent channel findings and proposed edits | A delivery duplicate leaves website results intact |
| M5 Decisions | approval.ts | Guard transitions, append history and derive active edits | Revoking one edit leaves the others active |
| M6 Export | export.ts | Apply active edits to copies, validate and serialize each file | One unsafe history cell blocks history download |
| M7 Browser | main.tsx, app.tsx, approval-ui.tsx, download.tsx, style.css | File reads, accessible evidence, decision forms and downloads | Replacing a file during a read cannot restore stale results |
| M8 Demo | demo-data.ts | Three fictional UTF-8 fixtures using the same importer | B07 follows the HLD walkthrough |
| M9 Session | session.ts | Pure revision, generation, reset and load transitions | A late read cannot overwrite a replacement |

M7 calls M1 for demo and local files, selects a profile and passes both to M9. M4 calls M2 once per dish and reuses that evidence for both channels. M5 consumes findings. M6 reads originals and M5's active decisions. M1–M6 are independent of React, storage, networks and clocks. Pass timestamps in from M7. Scaffold creates `types.ts` for every shared type and interface below, and `formula.ts` for the common guard. Use type-only imports. M9 owns session transitions and calls M4. M7 supplies bytes, events and timestamps. Supply UK directly until M3 ships.

## 2. CSV wire format

The selected slot determines the role. Keep the actual filename. Require UTF-8, comma separation, one header on physical line 1 and the exact columns below. Accept reordered columns, preserve their order and reject missing, extra or repeated headers. Every cell is text. Trim outer spaces on working values only. Keep case and leading zeros in IDs.

**recipes.csv** uses the composite key `(dish_id, ingredient_id)`. These abbreviated examples start at line 2.

```csv
dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis
B07,Butter Beans,I1,Butter,DEMO-1,milk,NONE,YES,NONE,NONE,NONE
B07,Butter Beans,I2,Beans,DEMO-2,NONE,NONE,YES,NONE,NONE,NONE
```

**website.csv** has one row per dish ID.

```csv
dish_id,dish_name,contains,may_contain
B07,Butter Beans,milk,NONE
```

**delivery.csv** has its own unique dish IDs.

```csv
dish_id,dish_name,contains,may_contain
B07,Butter Beans,NONE,NONE
```

M7 offers three blank templates named recipes.csv, website.csv and delivery.csv. Use exactly the header and first data row of each corresponding example above. Label the fictional row for replacement before import. Use the same CSV quoting and formula checks as downloads.

Require every value. A fictional supplier or kitchen reference identifies the evidence for each ingredient. YES attests that the ingredient and both lists have been assessed. NO, missing references, unrecognised ingredients or unresolved derivatives and exemptions require review. Never derive a declaration from a name.

List syntax is distinct lowercase tokens separated by pipes, e.g. `milk|soybeans`. Use uppercase `NONE` alone for an assessed empty list. Blank, mixed NONE, unknown tokens or overlap between lists require review. Retain raw tokens for display and editing.

| UK group ID | Accepted tokens |
| --- | --- |
| cereals | wheat, spelt, khorasan, rye, barley, oats |
| tree_nuts | almond, brazil_nut, cashew, hazelnut, macadamia, pecan, pistachio, walnut |
| Other groups | celery, crustaceans, eggs, fish, lupin, milk, molluscs, mustard, peanuts, sesame, soybeans, sulphites |

Use [the source notes](allergen-sources.md) for scope. India combines peanuts and tree nuts as `nut` and skips celery, lupin, molluscs, mustard and sesame. Preserve skipped tokens. Keep specific members in each list. Compare each named cereal and nut separately within its group so almond cannot satisfy a cashew claim. Unmapped variants and broad claims require clarification and reimport.

The three SO₂ fields describe the finished dish as consumed. Repeat the same triple on every ingredient row. Use three NONE values only for an assessed non-applicable measurement. A documented sulphites ingredient requires a nonnegative decimal, mg/kg or mg/L, and FINISHED. Missing, inconsistent or ingredient-only measurements require review. Compare decimal values without rounding. UK uses strictly above 10 in either unit, India uses at least 10 mg/kg and cannot use mg/L. Never convert between units. Preserve underlying evidence below the threshold. Evaluate assessed precautions separately.

## 3. Import and provenance

Reject a file above 2 MiB before reading. Decode with fatal UTF-8 validation and strip one leading BOM exactly once. Use Papa Parse on the decoded string with header, dynamicTyping, fastMode and skipEmptyLines all false, comma delimiter, double quote for quote and escape, and a step callback. Detect LF, CRLF or CR outside quotes and use that record separator consistently.

Start at offset 0 and line 1. For each step attach the current line to the record, then count physical breaks in the substring from the previous cursor to `meta.cursor`. Count CRLF once, including inside quotes. Advance the offset to that cursor. Ignore only the empty terminal record caused by a final separator. A quoted record starting on line 2 and spanning two lines puts the next record on line 4. Retain the header and decoded cells before normalization.

Run `isFormulaLike` on each original filename, header and cell before trimming. Show formula warnings immediately with the file, starting line and field where available. Keep these warnings separate from blocking issues. Warn that a filename can also appear in history. Offer rename or correction and reimport.

Reject malformed quoting, parser errors, empty files, invalid headers and unequal widths for that slot. Validate quote placement even when the parser tolerates stray quotes. Keep valid slots available. Retain semantic errors with their rows. A missing dish ID cannot be joined, so show that row separately and block edits for the affected slot until corrected. Never silently discard a bad row.

## 4. Strict TypeScript contract

The declarations below form one type-checkable specification. Use strict mode, readonly inputs and explicit narrowing. The browser supplies file bytes and renders untrusted values as text.

```ts
export type Channel = "website" | "delivery"
export type Slot = "recipes" | Channel
export type Profile = "UK" | "IN"
export type Claim = "Contains" | "May contain" | "Not declared"
export type State = Claim | "Unknown"
export interface Source {
  readonly slot: Slot
  readonly file: string
  readonly bytes: Uint8Array
}
export interface Row {
  readonly slot: Slot
  readonly file: string
  readonly line: number
  readonly cells: readonly string[]
}
export interface Issue {
  readonly code: "missing" | "size" | "encoding" | "syntax" | "header" |
    "width" | "value" | "duplicate" | "ambiguous" | "evidence" |
    "stale" | "checks" | "formula" | "decision"
  readonly file: string
  readonly line?: number
  readonly field?: string
  readonly message: string
  readonly recovery: string
}
export type Result<T> = { readonly ok: true, readonly value: T } |
  { readonly ok: false, readonly issues: readonly [Issue, ...Issue[]] }
export interface Table {
  readonly header: Row
  readonly rows: readonly Row[]
  readonly warnings: readonly Issue[]
  readonly issues: readonly Issue[]
}
export type Inputs = Readonly<Record<Slot, Result<Table>>>
export interface Rules {
  readonly profile: Profile
  readonly version: string
  readonly groups: ReadonlyMap<string, readonly string[]>
  readonly threshold: (value: string, unit: string) => boolean | "Unknown"
}
export interface Evidence {
  readonly group: string
  readonly token: string
  readonly state: State
  readonly knownPresence: readonly Row[]
  readonly issues: readonly Issue[]
}
export interface Trace {
  readonly key: string
  readonly revision: number
  readonly profile: Profile
  readonly version: string
  readonly channel: Channel
  readonly dishId: string
  readonly group: string
  readonly token: string
  readonly menu: readonly Row[]
  readonly recipe: readonly Row[]
  readonly reason: string
}
export type Difference = "Understated presence" | "Omission" |
  "Overstated presence" | "Missing precaution" |
  "Possible over-declaration" | "Unsupported precaution"
export type Finding = Trace & (
  | { kind: "Match", observed: Claim, expected: Claim }
  | { kind: "Needs review", observed: State, expected: State,
      issues: readonly [Issue, ...Issue[]], knownPresence: readonly Row[] }
  | { kind: "Change", observed: Claim, expected: Claim,
      label: Difference, requiresChecks: boolean })
export interface Decision {
  readonly action: "approve" | "revoke"
  readonly key: string
  readonly alias: string
  readonly reason: string
  readonly at: string
  readonly supplierChecked: boolean
  readonly kitchenChecked: boolean
}
export type Entry = (Decision & {
  readonly trace: Trace, readonly before: Claim, readonly after: Claim
}) | { readonly action: "reset", readonly at: string,
       readonly revision: number, readonly profile: Profile,
       readonly version: string, readonly reason: string }
export interface Session {
  readonly revision: number
  readonly inputs: Inputs
  readonly rules: Rules
  readonly findings: readonly Finding[]
  readonly history: readonly Entry[]
}
export type Output = "website.csv" | "delivery.csv" | "history.csv"
export interface ReadState {
  readonly generation: number
  readonly pending: boolean
  readonly current: Session | undefined
}
export declare function beginRead(state: ReadState): ReadState
export declare function finishRead(state: ReadState, generation: number,
  inputs: Inputs, rules: Rules, at: string): ReadState
export declare function isFormulaLike(raw: string): boolean
export declare function demo(): readonly Source[]
export declare function parse(source: Source): Result<Table>
export declare function selectRules(profile: Profile): Rules
export declare function derive(recipes: Table, dishId: string, rules: Rules): readonly Evidence[]
export declare function compare(inputs: Inputs, rules: Rules, revision: number): readonly Finding[]
export declare function load(previous: Session | undefined, inputs: Inputs,
  rules: Rules, at: string): Session
export declare function decide(session: Session, command: Decision): Result<Session>
export declare function active(session: Session): ReadonlyMap<string, Decision>
export declare function serialize(session: Session, output: Output): Result<string>
```

M1 owns parse, M2 derive, M3 selectRules, M4 compare, M5 decide and active, M6 serialize, M8 demo and M9 beginRead, finishRead and load. Resolve cells by header index. Validate string group and token IDs against the versioned profile at runtime. A missing slot is a failed Result. Show file issues even if no dish IDs exist.

## 5. Comparison and recovery

Index the union of dish IDs using case-sensitive keys. Group recipes by dish, require one consistent trimmed name and unique ingredient IDs. Never join by display name. For each channel require exactly one candidate per dish. Return all candidate rows for ambiguous joins and an empty array for a missing side. Recipe gaps affect both channels. A channel gap affects only that channel.

Aggregate each token across ingredients. Unknown outranks documented presence, which outranks assessed precaution, which outranks complete non-declaration. Retain known evidence even when blocked. If either side is Unknown, skip the matrix and emit Needs review. Otherwise use the following labels.

| Expected ↓ / observed → | Contains | May contain | Not declared |
| --- | --- | --- | --- |
| Contains | Match | Understated presence | Omission |
| May contain | Overstated presence | Match | Missing precaution |
| Not declared | Possible over-declaration | Unsupported precaution | Match |

Key each finding by JSON encoding the tuple [revision, profile, version, channel, dishId, group, token, menu starting lines, observed, expected]. Include the complete recipe group and original menu rows in Trace. A Match reports agreement with supplied records only.

M7 groups Needs review by dish ID and cause (issue code, source file, line and field). Combine affected channels and tokens within each group. Show one recovery action and expandable evidence, preserving every finding key. Count distinct groups, label the count and show matches behind a collapsed count. Keep changes individually actionable.

**Incomplete example.** Clear may_contain on recipes line 3 above. The delivery milk finding has kind Needs review, observed Not declared, expected Unknown, menu lines [2], recipe lines [2,3] and known presence [2]. Report evidence at recipes.csv line 3, field may_contain. Ask for a documented assessment and reimport. Website milk also needs review. Neither permits an edit. Restore NONE with supporting evidence and the website matches while delivery shows Omission.

## 6. Session and decision transitions

M9 starts with generation 0, pending false and no session. `beginRead` increments generation and marks pending. `finishRead` returns unchanged state for a stale generation or an already completed read. Otherwise call `load` once and clear pending. Profile switches also begin a generation and complete it with current inputs. M7 disables actions while pending and handles URL cleanup. Test reversed completion order, duplicate completion, invalid replacement and switching during a read.

Start at revision 1 with UK, no selections and empty history. On replacement or profile change immediately disable downloads and decisions, revoke old object URLs and use the generation from `beginRead`. Discard late reads from older generations. Load the new snapshot even if validation fails, increment revision, append one reset and recompute. Keep prior history in memory. Warn before discarding the session.

| Action | Guard | Outcome |
| --- | --- | --- |
| Approve | Current Change, inactive key, valid decision text, required checks complete | Append original → expected and activate that key |
| Revoke | Current active key and valid decision text | Append expected → original and deactivate only that key |
| Reset | Changed inputs, rules version or profile | Ignore all events through the latest reset when folding active keys |
| Invalid command | Unknown key, stale revision, repeated action, Match or Needs review | Return an issue and preserve the session |

Resolve edits from the current finding, never from UI-supplied cell values. Treat Contains → May contain, Contains → Not declared and May contain → Not declared as weakening. Require both supplier and kitchen confirmation. Keep `kind: "Change"` and `requiresChecks: true` while confirmations are pending. Display **Checks needed** and preserve the warning. For an otherwise valid approval, `decide` returns code `checks` without logging if neither, supplier alone or kitchen alone is confirmed. Test each of those three cases and verify both confirmations permit one approval. Uncertain underlying evidence still yields Needs review. Require a fictional alias and nonblank reason, validate both before logging and use ISO UTC timestamps. Fold events in append order even when timestamps tie.

## 7. Downloads and acceptance

Show counts of review items and unapplied changes per channel without double counting. For a valid menu copy original cells in original order. Group active edits by row and change only their tokens across the two lists. Preserve unrelated tokens and their order, append additions in stable token order and use NONE for an emptied list. Leave untouched cells exactly as decoded. A missing or rejected menu cannot produce its download.

History columns in append order are `action,at,alias,reason,revision,profile,version,key,channel,dish_id,group,token,file,line,before,after,supplier_checked,kitchen_checked`. Use the original menu starting line. Reset rows carry action, time, reason and new revision, profile and version with unrelated fields empty.

Use the single pure `isFormulaLike` implementation in `formula.ts` for import, filenames, alias, reason and export. Check every outgoing cell including headers and history before quoting. Scan the leading whitespace and first non-whitespace character for tab, CR, LF, =, +, - or @ including full-width equivalents. Check the original string before trimming. Use the same guard on decision text. Block only the affected file, identify each offending file, line and field, and guide correction and reimport. Never silently prefix or strip data. Quote every field, double internal quotes and emit UTF-8 with CRLF record separators. Revoke download URLs after use.

Use Vitest for the boundary tests above, all nine matrix cells per channel, missing counterparts, BOM, malformed quotes, duplicate headers, uneven widths, formula prefixes and 9.9/10/10.1 measurements. In Chromium run the full demo with recipe lines 8–9, website line 3 and delivery line 5. Approve milk, compare all three downloads, revoke and repeat. Verify keyboard access, announced errors, no file uploads and stale download prevention. These are implementation acceptance tests.
