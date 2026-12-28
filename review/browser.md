# Browser review

Windows, Node 22.17.0, Playwright 1.66.1 and Chromium 161.0.8219.4. The tests used fictional data on the production preview at http://127.0.0.1:4173/menusafe/.

## Results

All 25 tests passed. At 1280 × 800 and 320 × 800 the suite covered local imports, broken and missing files, recovery messages, source lines, approval, revocation, replacement and all three downloads. The demo sent only local asset requests. No additional requests, page errors or horizontal overflow appeared during the tested flows.

Fourteen regression checks covered findings 41–43, seven per width. Closing a filtered row returned focus to the next button or Status. Rows that stayed visible kept focus. Each file exposed its unmatched cells even when every ID was missing. Chromium screenshots at both widths showed the grouped claims from mock-up-data/3-missing-information. The five issue rows included four grouped reviews and one delivery correction.

The comparison test checked all six differences, agreement, incomplete evidence and the two checks for both channels. Butter Beans showed delivery line 5 beside recipe lines 8 and 9. Approval added milk to the delivery copy and preserved the website claim. Revocation restored NONE. History recorded both decisions and the reload reset. The downloads began with a UTF-8 byte order mark.

The demo showed seven issue rows and 306 matches. Filters preserved the review totals. Opening a second row closed the first. Approving under Change and revoking under Approved kept the row visible, its count correct and focus on the decision message. Closing the row applied the filter again.

## Layout and accessibility

Chromium screenshots covered start, loaded, open evidence, both checks, approval, replacement warning and broken files at 1440, 1280 and 320 px. The first layout stranded the last word of the summary, used wide form fields and displayed empty filters after failed imports. The revised layout balances the heading, aligns form fields and shows recovery instructions.

The desktop bar initially overlapped the table. An invalid nested CSS selector then left it below the viewport. The final grid reserves its own row. The bar ended at 788 px on a 1280 × 800 screen and 888 px on a 1440 × 900 screen. Keyboard tests checked focus above the bar, including after opening a row. On phones the downloads follow the table.

Sixteen axe scans covered eight states at each of 1280 and 320 px. Each evaluated 20–31 passing rules with zero violations. Four desktop scans returned an incomplete colour contrast result for the heading or filters after scrolling to evidence, approval, the checks error or both checks. The remaining 12 scans had no incomplete results. Playwright attaches the JSON reports and saves them in the ignored test-results directory.

Keyboard automation covered Tab, Enter, Space, focus outlines, the 44 px check labels, warning focus, Keep working and Load anyway. The tests checked live status and alert text.

| Human check | Status |
| --- | --- |
| Keyboard walkthrough | Not done |
| Screen reader announcements and navigation | Not done |
| Visual contrast inspection | Not done |

The sandbox initially denied loopback access. A temporary routed run exposed three locator failures. The corrected locators passed against the actual preview. Additional checks exposed the desktop bar and filtered focus defects described above. The final run used the repository configuration.
