import type { Evidence, Issue, Row, Rules, Table } from "./types"

const singles = [
  "celery", "crustaceans", "eggs", "fish", "lupin", "milk", "molluscs",
  "mustard", "peanuts", "sesame", "soybeans", "sulphites"
]

export const UK: Rules = {
  profile: "UK",
  version: "UK-1",
  groups: new Map<string, readonly string[]>([
    ["cereals", ["wheat", "spelt", "khorasan", "rye", "barley", "oats"]],
    ["tree_nuts", ["almond", "brazil_nut", "cashew", "hazelnut", "macadamia", "pecan", "pistachio", "walnut"]],
    ...singles.map(name => [name, [name]] as const)
  ]),
  threshold(value, unit) {
    if (!["mg/kg", "mg/L"].includes(unit) || !/^\d+(\.\d+)?$/.test(value)) return "Unknown"
    // Compare as decimal text so a tiny excess over 10 survives.
    const [whole, fraction = ""] = value.replace(/^0+(?=\d)/, "").split(".")
    return whole.length > 2 || (whole.length === 2 &&
      (whole > "10" || (whole === "10" && /[1-9]/.test(fraction))))
  }
}

const vocabulary = new Set([...UK.groups.values()].flat())

function combineEvidence(
  rules: Rules, rows: readonly Row[], issues: readonly Issue[],
  presence: ReadonlyMap<string, readonly Row[]>, risks: ReadonlySet<string>,
  above: ReturnType<Rules["threshold"]>
): readonly Evidence[] {
  const result: Evidence[] = []
  for (const [group, tokens] of rules.groups) {
    for (const token of tokens) {
      const sources = presence.get(token) ?? []
      const confirmed = token === "sulphites" ? above === true : sources.length > 0
      const knownPresence = token === "sulphites" && confirmed && !sources.length ? rows : sources
      result.push({ group, token, knownPresence, issues,
        state: issues.length ? "Unknown" : confirmed ? "Contains" :
          risks.has(token) ? "May contain" : "Not declared" })
    }
  }
  return result
}

export function derive(recipes: Table, dishId: string, rules: Rules): readonly Evidence[] {
  const columns = new Map(recipes.header.cells.map((name, i) => [name, i]))
  function cell(row: Row, field: string) {
    const index = columns.get(field)
    return index === undefined ? "" : row.cells[index]?.trim() ?? ""
  }
  const id = dishId.trim()
  const rows = recipes.rows.filter(row => id && cell(row, "dish_id") === id)
  const lines = new Set(rows.map(row => row.line))
  const issues = recipes.issues.filter(i => i.line === undefined || i.line === 1 ||
    (i.field === "dish_id" && i.code === "missing") || lines.has(i.line))
  function gap(row: Row, field: string, message: string) {
    issues.push({ code: "evidence", file: row.file, line: row.line, field, message,
      recovery: "Check the documented assessment, correct the recipe and reimport." })
  }
  if (!rows.length) gap(recipes.header, "dish_id", "Missing recipe for " + id)
  for (const row of recipes.rows) {
    if (!cell(row, "dish_id")) gap(row, "dish_id", "Missing dish ID")
  }

  const ingredients = new Set<string>()
  const presence = new Map<string, Row[]>()
  const risks = new Set<string>()
  function list(row: Row, field: string) {
    const raw = cell(row, field)
    if (raw === "NONE") return new Set<string>()
    const tokens = raw.split("|")
    const unique = new Set(tokens)
    if (unique.size !== tokens.length || tokens.some(t => !vocabulary.has(t))) {
      gap(row, field, "Expected distinct named allergens or NONE")
    }
    return unique
  }

  function checkRow(row: Row) {
    for (const field of ["dish_name", "ingredient_id", "ingredient_name", "source_ref"]) {
      if (!cell(row, field)) gap(row, field, "Missing " + field)
    }
    if (cell(row, "dish_name") !== cell(rows[0], "dish_name")) gap(row, "dish_name", "Conflicting dish names")
    const key = cell(row, "ingredient_id")
    if (ingredients.has(key)) gap(row, "ingredient_id", "Duplicate ingredient ID")
    ingredients.add(key)
    if (cell(row, "complete") !== "YES") gap(row, "complete", "Incomplete assessment")

    const contains = list(row, "contains")
    for (const token of contains) {
      const sources = presence.get(token) ?? []
      sources.push(row)
      presence.set(token, sources)
    }
    for (const token of list(row, "may_contain")) {
      if (contains.has(token)) gap(row, "may_contain", "Conflicting claims for " + token)
      risks.add(token)
    }
    return contains.has("sulphites")
  }

  let measurement: string[] | undefined
  let above: boolean | "Unknown" = "Unknown"
  function readMeasurement(row: Row, listsSulphites: boolean) {
    const fields = ["so2_value", "so2_unit", "so2_basis"]
    const triple = fields.map(field => cell(row, field))
    measurement ??= triple
    const mismatch = triple.findIndex((v, i) => v !== measurement?.[i])
    if (mismatch >= 0) gap(row, fields[mismatch], "Inconsistent finished dish measurement")
    if (triple.every(v => v === "NONE")) {
      if (listsSulphites) gap(row, "so2_value", "Missing finished dish measurement")
      return
    }
    const [value, unit, basis] = triple
    above = rules.threshold(value, unit)
    if (basis !== "FINISHED") gap(row, "so2_basis", "Expected finished dish measurement")
    if (above === "Unknown") {
      gap(row, /^\d+(\.\d+)?$/.test(value) ? "so2_unit" : "so2_value", "Invalid SO2 value or unit")
    }
  }

  for (const row of rows) {
    const listsSulphites = checkRow(row)
    readMeasurement(row, listsSulphites)
  }
  return combineEvidence(rules, rows, issues, presence, risks, above)
}
