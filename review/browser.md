# Browser review

28 December 2026, Windows, Node 22.17.0, Chromium 161.0.8219.4. Playwright ran against the production build at http://127.0.0.1:4173/menusafe/. The separate browser review used port 4174. Both used fictional data.

## Results

All nine Playwright tests passed. The demo and local import workflows ran at 1280 × 800 and 320 × 800. The tests checked the opening text, primary demo button, summary, file labels, malformed and missing inputs, and the compact and expanded recipe evidence. The comparison test covered all six differences in both menus, the checks prompt, incomplete evidence and agreement.

Butter Beans showed delivery line 5 and recipe lines 8 and 9. Approval added milk to delivery line 5, kept the website claim and recorded the decision in history. Revocation restored NONE. Keep working preserved the approval. Load anyway cleared it and recorded a reset. Each download began with one UTF-8 BOM.

The demo requested only local page assets. The tests saw no further requests during import, review or download, no page errors and no horizontal overflow at either width.

## Accessibility

Twelve axe scans covered six states at each width. These were the start, demo, evidence, reload warning, checks error and rejected file states. Each scan evaluated 21 to 28 passing rules with zero violations and zero incomplete results. The tests check the URL and page readiness, save JSON under the ignored test-results directory and attach the reports to Playwright results.

At both widths, Keep working had a solid blue background and Load anyway had a blue outline. After Load anyway, focus moved to the new summary heading for the demo, valid replacement files and a malformed website file.

Automated keyboard checks covered Tab, Enter, Space, visible focus, disclosure state, warning focus and focus restoration. The tests checked labelled inputs, 44 px confirmation targets and live status and alert text. Axe included contrast checks.

| Human check | Status |
| --- | --- |
| Keyboard walkthrough | Not done |
| Screen reader announcements and navigation | Not done |
| Visual contrast inspection | Not done |

The first run passed seven tests. Two failed because the ingredient ID locator matched both recipe rows, including a collapsed row. Restricting it to visible terms fixed the test. The full rerun passed all nine.
