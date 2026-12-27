---
name: menusafe-allergen-rules
description: Use when writing, testing or reviewing MenuSafe allergen rules, dish matching, channel comparisons, corrections or CSV export.
---

# Compare fictional records

Read `docs/HLD.md` for behaviour and `docs/allergen-sources.md` for the UK 14
(default), optional India FSSAI groups, evidence requirements and exceptions.
Use fixed, versioned rules only. Never use AI or guess from dish or ingredient
names. Never call a dish safe. A match means the supplied records agree.

**If a rule source is unclear or conflicts with another source, stop and request
a decision** through `menusafe-task-loop`. Cite the disputed passage and block
the affected work. Never invent an exemption or choose a threshold by analogy.

## Join and retain evidence

1. Preserve each file name, original cells and starting line, counting the header
   as line 1 even when a quoted field spans lines. Keep ingredient IDs, names,
   source references, assessments, completeness flags, measurements and units.
2. Trim outer spaces and join by exact, case-sensitive dish ID. Group recipe
   ingredients by dish. Require one consistent recipe name, unique ingredient
   IDs within the dish and one row per dish per menu.
3. Treat conflicting recipe names, duplicate ingredient keys or duplicate IDs
   within a channel as ambiguous. Show all candidate rows. For a missing match,
   identify the absent counterpart. Ask for corrected files and reimport.
4. For each discrepancy show the menu row and **all** supporting recipe rows.
   Record input revision, rules version, channel, dish, allergen, observed and
   expected states and reason. Keep evidence even when review blocks an edit.

## Derive one state per allergen

Aggregate all ingredients. Compare website and delivery independently.

- **Unknown takes precedence** over every other state on either side. Missing
  files, rows, required values or assessments, incomplete evidence, conflicting
  claims, ambiguous joins, unrecognised ingredients, vague groups, uncertain
  derivatives or exemptions give **Needs review**. Skip the matrix, identify
  the gap and block affected corrections. Recipe gaps affect both channels.
  A menu gap affects only that channel. Retain any known presence.
- **Contains** requires documented presence meeting any applicable threshold.
- **May contain** requires explicitly assessed cross-contact risk without
  confirmed presence. A missing assessment is Unknown.
- **Not declared** means neither state appears in complete lists. Require the
  literal `NONE` for an empty list. A blank is Unknown. Silence proves no absence.

Keep the specific cereal, nut, ingredient and derivative in evidence. Distinguish
UK peanuts from tree nuts and group both as Nut for India. Preserve declarations
outside the selected profile. Never propose deleting one on a profile switch.

Use the finished dish as consumed, including reconstitution where applicable.
UK total SO₂ must be **> 10 mg/kg or > 10 mg/L**. India sulphite must be
**≥ 10 mg/kg**. Exactly 10 mg/kg qualifies only in India. Never equate mg/L
with mg/kg or substitute a supplier's ingredient concentration. Missing or
inapplicable units or an uncertain measurement basis give **Needs review**.

## Compare complete evidence

| Recipe evidence | Menu contains | Menu may contain | Menu not declared |
| --- | --- | --- | --- |
| Contains | Match | Understated presence | Omission |
| May contain | Overstated presence | Match | Missing precaution |
| Not declared | Possible over-declaration | Unsupported precaution | Match |

## Correct and export

Show the original claim and proposed recipe state for each discrepancy.
Require supplier **and** kitchen checks before weakening or removing any warning.
If either check is unresolved, keep the warning and return to **Needs review**.
Never preselect changes. Require individual owner approval of each precise edit.

Append each approval and revocation to session history with fictional alias,
timestamp, reason, finding key, channel, row and before/after values. Revocation
restores the original claim. On input replacement or profile change, invalidate
approvals, log the reset, recalculate and disable stale downloads.

Show unresolved counts. Apply only active approvals to copies of the menus.
Preserve all other claims. Export website.csv, delivery.csv and history.csv.
Quote every cell and double embedded quotes. Block export for formula prefixes
(`=`, `+`, `-`, `@`, tab, CR or LF), including after whitespace and full-width
variants. Check headers and history too. Reject invalid decision text before
logging. Identify offending input cells for correction and reimport.

## Test checklist

- [ ] For every group in both profiles, complete positive and negative fixtures
      give Contains and Not declared respectively. Multiple allergens survive.
- [ ] With no precaution, 9.9, 10 and 10.1 mg/kg give Not declared, Not declared,
      Contains in the UK and Not declared, Contains, Contains in India.
      UK mg/L follows the UK sequence. India with only mg/L needs review.
- [ ] Ingredient-only concentration, missing units or unclear exemption → Needs review.
- [ ] Assessed risk alone → May contain. Confirmed presence with complete
      assessments → Contains. Remove an assessment → Needs review even with known milk.
- [ ] Exercise every matrix cell in each channel and assert its exact label.
      For B07, website line 3 matches and delivery line 5 shows an omission
      supported by recipes lines 8 and 9. No result gives a safety verdict.
- [ ] Outer spaces match. Case differences and equal names with different IDs
      never join. Each duplicate or conflicting key shows candidates and blocks edits.
- [ ] Remove each required value, replace `NONE` with a blank, introduce conflicting
      claims or an unknown ingredient → Needs review and no approval. A missing
      recipe affects both channels. Missing delivery leaves website results intact.
- [ ] Unchecked downgrade stays blocked. Approve one edit → only that claim changes.
      Revoke, reimport or switch profile → no old edit applies and history remains.
- [ ] Multiline CSV retains starting lines. Quotes round-trip. Formula prefixes
      in any download block export. Invalid aliases and reasons never enter history.
