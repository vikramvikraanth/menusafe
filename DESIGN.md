# MenuSafe interface

## Two directions

**A. Comparison table (recommended).** A compact file strip sits above channel counts and a table of dish, channel, allergen, original claim, recipe evidence and status. Expand a row to align the original menu line and ingredient lines directly beneath the claims. This keeps neighbouring discrepancies visible while checking several dishes.

**B. Dish list.** Below the same file strip, a left list shows dish IDs and unresolved counts. A right pane aligns both channels and the recipe lines for the selected dish. This gives long ingredient lists more space but requires switching dishes to scan omissions.

## Review flow

Start with Load demo and three labelled file inputs with template links. Once loaded, keep filenames and Replace available. Show outstanding items first, grouped by dish and cause, with matches collapsed. Keep line numbers, filenames, raw values and references visible in expanded evidence. Pair each outcome with a labelled icon, hidden from assistive technology when redundant.

| State | Icon | Next action |
| --- | --- | --- |
| Change | Pencil | Compare before and after, enter alias and reason, approve one edit |
| Checks needed | Clipboard | Confirm supplier and kitchen separately before weakening a warning |
| Needs review | Warning triangle | Show missing field, source line and known presence. Correct the file and reimport. Disable approval |
| Match | Equals sign | Show agreement in neutral ink with no edit |

Place Revoke beside each approved edit. End with per-channel counts and three named download buttons. Explain blocked downloads at the control and link to the offending cell.

## Presentation and interaction

Use system-ui, 16px body, 14px table text with tabular numbers, 20px section headings and 1.5 line height. Use white rows, #F1F4F7 headers, #182532 ink, #465667 secondary text and one #174C82 blue accent for selected rows, focus and primary actions with white text. Mark selection with an inset line. Use 8px cell padding, 24px section gaps and 44px control targets.

Use native buttons, labelled inputs, table captions and scoped headers. Hover underlines links or outlines controls. Focus uses a 3px blue outline with 3px white separation. Pressed controls use an inset border. Disabled controls retain legible text and a nearby explanation. During reads announce progress politely, mark the region busy and lock decisions and downloads. Show inline errors linked to fields and focus the error summary after failed submission. Preserve valid files. Announce changed counts without moving focus.

Tab follows the workflow. Enter or Space activates buttons. Disclosure buttons expose expanded state and keep focus on collapse. At 320px stack claims and evidence in labelled pairs within each dish, wrap filenames and action labels, and keep decisions after their evidence. Avoid viewport scrolling sideways. Verify with keyboard, a screen reader and axe on the implemented interface.
