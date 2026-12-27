import { derive, UK } from "./rules"
import type { Channel, Claim, Difference, Evidence, Finding, Inputs, Issue, Row, Rules, State, Trace } from "./types"

const matrix: Record<Claim, Record<Claim, Difference | "Match">> = {
  "Contains": { "Contains": "Match", "May contain": "Understated presence", "Not declared": "Omission" },
  "May contain": { "Contains": "Overstated presence", "May contain": "Match", "Not declared": "Missing precaution" },
  "Not declared": { "Contains": "Possible over-declaration", "May contain": "Unsupported precaution", "Not declared": "Match" }
}

function issue(row: Row, field: string, message: string, code: Issue["code"] = "value"): Issue {
  return { code, file: row.file, line: row.line, field, message,
    recovery: "Correct the source records and reimport." }
}

// Keep file-wide issues separate so one bad dish does not block an unrelated edit.
function index(input: Inputs[keyof Inputs]) {
  const rows = new Map<string, Row[]>()
  const byLine = new Map<number, Issue[]>()
  const global: Issue[] = []
  if (!input.ok) return { rows, issues: () => input.issues }
  const table = input.value
  const column = table.header.cells.indexOf("dish_id")
  for (const problem of table.issues) {
    if (problem.line === undefined || problem.line === 1) global.push(problem)
    else {
      const list = byLine.get(problem.line) ?? []
      list.push(problem)
      byLine.set(problem.line, list)
    }
  }
  for (const row of table.rows) {
    const id = row.cells[column]?.trim()
    if (!id) {
      global.push(issue(row, "dish_id", "Missing dish ID", "missing"))
      continue
    }
    const list = rows.get(id) ?? []
    list.push(row)
    rows.set(id, list)
  }
  function issues(group: readonly Row[]) {
    return global.concat(group.flatMap(row => byLine.get(row.line) ?? []))
  }
  return { rows, issues }
}

function readMenu(input: Inputs[Channel], rows: readonly Row[], problems: readonly Issue[], id: string,
  vocabulary: ReadonlySet<string>) {
  const issues = [...problems]
  const contains = new Set<string>()
  const risks = new Set<string>()
  if (input.ok) {
    const header = input.value.header
    if (!rows.length) issues.push(issue(header, "dish_id", "Missing menu row for " + id, "missing"))
    if (rows.length > 1) {
      issues.push(issue(rows[0], "dish_id", "Duplicate menu ID", "duplicate"))
    } else if (rows.length === 1) {
      const row = rows[0]
      const cell = (name: string) => row.cells[header.cells.indexOf(name)]?.trim() ?? ""
      if (!cell("dish_name")) issues.push(issue(row, "dish_name", "Missing dish name", "missing"))
      for (const field of ["contains", "may_contain"]) {
        const raw = cell(field)
        if (raw === "NONE") continue
        const target = field === "contains" ? contains : risks
        for (const token of raw.split("|")) {
          if (!vocabulary.has(token) || target.has(token) || (field === "may_contain" && contains.has(token))) {
            issues.push(issue(row, field, "Expected distinct, non-conflicting allergen names or NONE"))
            break
          }
          target.add(token)
        }
      }
    }
  }
  function state(token: string): State {
    if (issues.length) return "Unknown"
    return contains.has(token) ? "Contains" : risks.has(token) ? "May contain" : "Not declared"
  }
  return { state, issues }
}

function classify(trace: Omit<Trace, "key" | "reason">, evidence: Evidence, observed: State,
  menuIssues: readonly Issue[]): Finding {
  const { revision, profile, version, channel, dishId, group, token, menu } = trace
  const expected = evidence.state
  const key = JSON.stringify([revision, profile, version, channel, dishId, group, token,
    menu.map(row => row.line), observed, expected])
  if (expected === "Unknown" || observed === "Unknown") {
    const [first, ...rest] = [...evidence.issues, ...menuIssues]
    return { ...trace, key, kind: "Needs review", observed, expected, reason: first.message,
      issues: [first, ...rest], knownPresence: evidence.knownPresence }
  }
  const label = matrix[expected][observed]
  if (label === "Match") return { ...trace, key, kind: label, observed, expected, reason: "The records agree." }
  const requiresChecks = observed === "Contains" || (observed === "May contain" && expected === "Not declared")
  return { ...trace, key, kind: "Change", observed, expected, label, reason: label, requiresChecks }
}

export function compare(inputs: Inputs, rules: Rules, revision: number): readonly Finding[] {
  const recipes = index(inputs.recipes)
  const menus = { website: index(inputs.website), delivery: index(inputs.delivery) }
  const ids = new Set([...recipes.rows.keys(), ...menus.website.rows.keys(), ...menus.delivery.rows.keys()])
  // The CSV vocabulary includes declarations outside the selected profile.
  const vocabulary = new Set([...UK.groups.values(), ...rules.groups.values()].flat())
  const findings: Finding[] = []
  for (const dishId of ids) {
    const recipe = recipes.rows.get(dishId) ?? []
    const input = inputs.recipes
    const evidence: readonly Evidence[] = input.ok
      ? derive({ ...input.value, rows: recipe, issues: recipes.issues(recipe) }, dishId, rules)
      : [...rules.groups].flatMap(([group, tokens]) => tokens.map(token => ({
        group, token, state: "Unknown" as const, knownPresence: [], issues: input.issues
      })))
    for (const channel of ["website", "delivery"] as const) {
      const source = menus[channel]
      const menu = source.rows.get(dishId) ?? []
      const claims = readMenu(inputs[channel], menu, source.issues(menu), dishId, vocabulary)
      for (const item of evidence) {
        const { group, token } = item
        findings.push(classify({ revision, profile: rules.profile, version: rules.version,
          channel, dishId, group, token, menu, recipe }, item, claims.state(token), claims.issues))
      }
    }
  }
  return findings
}
