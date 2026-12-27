# Comparing fictional menus

Start with **Load demo** or download the three templates. Replace each example row with fictional records. Save each file as comma-separated UTF-8 CSV, up to 2 MiB. Choose the files under **Recipes**, **Website menu** and **Delivery menu**, then select **Compare files**.

For three ready-to-load examples with expected results, see the [sample file guide](../mock-up-data/README.md).

## CSV columns

Keep the exact headings. Column order can vary. Quote fields containing commas, quotes or line breaks and double any quotes inside a field.

### Recipes

Use one row per ingredient. Keep the dish name consistent and give each ingredient a unique ID within the dish. Use a fictional supplier or kitchen reference for `source_ref`.

```csv
dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis
B07,Butter Beans,I1,Butter,DEMO-1,milk,NONE,YES,NONE,NONE,NONE
B07,Butter Beans,I2,Beans,DEMO-2,NONE,NONE,YES,NONE,NONE,NONE
```

Use `YES` for a complete assessment of the ingredient and both lists. Use `NO` for incomplete evidence. The three sulphite fields describe the finished dish. Repeat the same measurement on every ingredient row, such as `12,mg/kg,FINISHED`. Use `mg/kg` or `mg/L`. The UK comparison uses a threshold strictly above 10. Use three `NONE` values only when the measurement is inapplicable after assessment.

### Website and delivery

Use one row per dish in each menu. Keep IDs identical across files, including case and leading zeros. MenuSafe trims outer spaces and joins by ID.

```csv
dish_id,dish_name,contains,may_contain
B07,Butter Beans,milk,NONE
```

For the delivery example, change the last line to `B07,Butter Beans,NONE,NONE`.

Use distinct lowercase [allergen tokens](contract.md#2-csv-wire-format) separated by pipes, such as `milk|soybeans`. Put documented ingredients in `contains` and assessed cross-contact risks in `may_contain`. Keep the lists separate. Use `NONE` alone for a checked empty list. A blank requires review.

## Review and approve

Filter by menu or status. Choose the match count to see agreement between records. Open a row to compare the original menu line with all recipe lines. Highlighted cells show the evidence. **Show full row** reveals the remaining recipe fields.

Read the before and after values and the exact edit. Enter a fictional name and reason, then approve one correction. **Checks needed** requires both supplier and kitchen confirmations before weakening a warning. **Needs review** requires corrected evidence and reimport.

To reverse a decision, open the approved row, choose **Revoke this correction**, provide a name and reason and select **Revoke approval**.

## Downloads

- **website.csv** and **delivery.csv** apply active approvals to copies. Unapproved claims keep their original values.
- **history.csv** records approvals, revocations and resets with timestamps. Decisions include the name, reason, source line and before and after values.

Check the review and unapplied counts before using a copy. Download the files before replacing inputs. **Replace files** reopens the pickers. Loading new files or the demo clears active approvals after confirmation and records a reset. **Keep working** retains the current decisions. Refreshing the page clears the session.

## Troubleshooting

- **Could not be compared** means a required file failed. Check the filename and recovery message. Verify encoding, headers, quoting and row widths, then retry. A broken menu can leave the other comparison available.
- **Needs review** can indicate missing rows, duplicate IDs, incomplete assessments or conflicting values. Check the indicated line and field. Line 1 is the header.
- **Blocked download** means a file is unavailable or a cell could be interpreted as a spreadsheet formula. Correct the source value or filename and reimport. Use plain text for names and reasons.
- **Excel** can use the UTF-8 byte order mark at the start of each download to recognise the encoding. If characters look wrong, import the file as UTF-8 with a comma delimiter. Set IDs to text to preserve leading zeros.

Agreement only describes the supplied records. Always check supplier and kitchen evidence separately.
