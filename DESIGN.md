# MenuSafe interface

## Selected layout

The owner chose the comparison table. A compact file strip sits above the summary, channel counts and a table of dish, channel, allergen, original claim, recipe evidence and status. Expand a row to align the original menu line and ingredient lines directly beneath the claims.

Before import, show “Compare your website and delivery menus with your recipe records.” Make **Load demo** the primary action.

After import, lead with one sentence above the counts and table. For example, “Your delivery menu has one difference and your website matches the recipe records.” Include any outstanding reviews, as in “Your delivery menu has one difference and two website items need review.” Only report agreement for complete comparisons.

## Words on screen

Keep the left column in code and history. Use the right column on screen, substituting the actual channel and specific allergen. For missing evidence name the gap and the affected file.

| Internal label | Example sentence |
| --- | --- |
| Understated presence | Your delivery menu says “may contain milk” but the recipe lists milk, so review changing the warning to “contains milk”. |
| Omission | Your website leaves out the milk listed in the recipe, so review adding “contains milk”. |
| Overstated presence | Your website says “contains milk” but the recipe says “may contain milk”, so check with your supplier and kitchen before changing it. |
| Missing precaution | Your delivery menu leaves out the recipe’s “may contain milk” warning, so review adding it. |
| Possible over-declaration | Your website lists milk but the recipe records do not, so check with your supplier and kitchen before removing it. |
| Unsupported precaution | Your delivery menu says “may contain almonds” but the recipe records do not, so check with your supplier and kitchen before removing the warning. |
| Checks needed | Confirm the milk warning with both your supplier and kitchen before changing your delivery menu. |
| Needs review | To check milk on your website, complete the missing recipe assessment and load the corrected file again. |
| Match | Your website and recipe records agree about milk. |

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
