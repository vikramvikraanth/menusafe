# Review resolution

The owner approved findings 41–43 on 28 December 2026. The first two also appear in [the code review](codex.md). The original browser run reproduced 12 failures across both widths. The two checks for a row that stayed visible passed.

## 41 · Fixed

Closing a row restores focus after the table updates. Focus stays on the same button when the row remains. When it disappears, focus moves to the next button, or the preceding button at the end of the list. An empty list returns focus to Status. Keyboard tests covered approval under Change and revocation under Approved.

## 42 · Fixed

Each file lists unmatched rows beside its problems. Expand the filename and starting line to see every original cell. Tests covered recipes and both menus with mixed IDs and with every ID missing. Unmatched rows add no matches. Affected corrections remain blocked.

## 43 · Fixed

Grouped claims list named allergens under Contains and May contain. Incomplete records show Unknown. Known recipe allergens remain visible. The missing-information files show Contains milk for Cheese chips and Contains wheat, eggs for Egg sandwich. Fish fingers retains known fish beside Unknown.

The [browser review](browser.md) records the Chromium checks. The changes affect presentation and focus only.
