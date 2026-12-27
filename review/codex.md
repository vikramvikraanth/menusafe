# Codex code review

Reviewed commit `892cc8814663d3d87a946a236eb866f563b7a135` in Codex session `01a2b8f7-68ea-7cd1-a379-80ed833f8bd5` on 28 December 2026. The product and browser test files matched the commit. Concurrent guide and task plan changes were outside this review.

## Findings

### Medium · A row without a dish ID loses its visible evidence

Locations: `src/compare.ts` lines 36–43, `src/files.tsx` lines 99–106 and `src/review.tsx` lines 211–222.

Import this fictional recipe and these menus using Compare files.

| File | Header | Line 2 |
| --- | --- | --- |
| recipes.csv | dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis | A,Beans,I1,Butter,DEMO,milk,NONE,YES,NONE,NONE,NONE |
| website.csv | dish_id,dish_name,contains,may_contain | ,Unassigned soup,fish,NONE |
| delivery.csv | dish_id,dish_name,contains,may_contain | A,Beans,NONE,NONE |

Open the website review. The page identifies the empty ID, blocks website edits and still offers the delivery correction. The original website row disappears from the evidence. Neither the file strip nor the expanded review shows “Unassigned soup” or its fish declaration. The index skips the row after recording a file-wide issue. The file strip renders only issue text and the review shows the missing counterpart for A.

Section 3 of the contract requires a separate display for an unjoinable row. Show its original cells under their own headers beside the file and line, without assigning it to a dish. Retain the slot-wide edit block. Test the same condition in recipes and both menus, including a file with only unassigned rows.

### Medium · Closing a retained decision loses keyboard focus

Location: `src/review.tsx` lines 159 and 203–206. The existing filter test in `e2e/menu.spec.ts` checks that the row disappears after closing but skips the next focus target.

Load the demo. Select Delivery and Change. Open Butter Beans, enter a fictional name and reason, then approve the milk correction. The approved row stays open with its decision message. Activate Approved Close with Enter. The row disappears and `document.activeElement` becomes BODY. The user loses their place when continuing by keyboard.

When closing removes the row from the selected filter, move focus to the next available disclosure or the Status selector. Keep focus on the disclosure when the row remains. Repeat the check after revocation under Approved.

## Scope and verification

Both findings reproduced in Chromium at 1280 × 800 and 320 × 800 on a separate local Vite server. The checks observed no page errors or external requests.

Reviewed the fixed UK groups, named cereal and nut members, finished-dish sulphite threshold, incomplete assessments, duplicate keys, channel isolation and source lines. Checked strict CSV decoding and quoting, physical line tracking, formula warnings, local file reads, React text rendering and revision handling. Traced individual approvals, checks for weaker claims, revocation, reset history, ordered token edits and formula guards through export. The optional India profile was outside this snapshot.

This review recorded findings for the fix task. It did not change product code or perform a human screen reader review.
