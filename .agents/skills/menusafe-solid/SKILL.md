---
name: menusafe-solid
description: Use when writing, refactoring or reviewing any TypeScript or React code in MenuSafe, including pure functions, typed modules, components and tests.
---

# SOLID in MenuSafe

Apply these principles to small pure functions, typed modules and React components.
Read `docs/contract.md` and the relevant code before changing a boundary.

## Single responsibility

- **Rule** Give each module one reason to change. Keep each function focused on one operation within that responsibility.
- **Example** `csv.ts` retains raw cells and starting lines. `rules.ts` derives evidence from those rows. A change to the sulphite threshold belongs in the rule profile.
- **Broken when** Changing a threshold requires editing the CSV parser.

## Open for extension, closed for modification

- **Rule** Extend jurisdiction-specific behaviour through a versioned `Rules` profile. Keep comparison independent of the jurisdiction.
- **Example** Add India's groups and threshold in `india.ts` and expose them through `selectRules` in `jurisdiction.ts`. Pass the profile to `compare` without editing `compare.ts`.
- **Broken when** `compare.ts` branches on `rules.profile` to decide whether 10 mg/kg qualifies.

## Liskov substitution

- **Rule** Every profile must honour the `Rules` contract in `types.ts`. Supply the profile, version and groups, and preserve all three threshold results, including `Unknown`.
- **Example** For 10 mg/L, the India threshold returns `Unknown` because the unit is inapplicable. Comparison yields `Needs review` and retains known presence.
- **Broken when** A profile returns `false` for an unsupported unit, allowing incomplete evidence to pass through the comparison matrix.

## Interface segregation

- **Rule** Give functions narrow, readonly inputs and components small props. Use the contract's public signatures and pass only the data each helper or component needs.
- **Example** An evidence component in `app.tsx` can render the menu and recipe rows from a finding without receiving session history or approval callbacks.
- **Broken when** A component that displays source lines needs the entire `Session` and a decision handler.

## Dependency inversion

- **Rule** Keep `csv.ts`, `rules.ts`, `jurisdiction.ts`, `compare.ts`, `session.ts`, `approval.ts` and `export.ts` pure. Pass time, file data and profiles as arguments. Never import React or browser APIs in these modules.
- **Example** The browser reads file bytes and passes a `Source` to `parse`. It supplies the parsed inputs, selected `Rules` and UTC timestamp to `finishRead` in `session.ts`.
- **Broken when** `approval.ts` reads the clock to timestamp a decision instead of using `Decision.at`.

## Limits

- `docs/contract.md` and `menusafe-allergen-rules` take precedence over this skill.
- Create files only within the task's claimed paths.
- Never add classes, factories, containers, single-use interfaces or extra layers just to satisfy a principle.
- Prefer correct, simple code over abstraction. Reuse existing functions such as `isFormulaLike` in `formula.ts`.

## Review checklist

- [ ] Does each changed module have one reason to change?
- [ ] Can India be added through a rule profile without editing comparison?
- [ ] Does every profile honour `Rules` and return `Unknown` for inapplicable measurements?
- [ ] Does `Unknown` on either side yield `Needs review`, retain known presence and block edits?
- [ ] Are function inputs and component props limited to what each consumer needs?
- [ ] Do pure modules receive time, file data and profiles as arguments and avoid React and browser APIs?
- [ ] Does export apply only active, owner-approved edits to copies of the original menus?
- [ ] Are new files within claimed paths and every added abstraction necessary?
