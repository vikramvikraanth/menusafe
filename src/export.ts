import { active } from "./approval"
import { isFormulaLike } from "./formula"
import type { Entry, Finding, Issue, Output, Result, Session, Table } from "./types"

const historyHeader = "action,at,alias,reason,revision,profile,version,key,channel,dish_id,group,token,file,line,before,after,supplier_checked,kitchen_checked".split(",")

function historyRow(event: Entry): string[] {
  if (event.action === "reset") {
    return [event.action, event.at, "", event.reason, String(event.revision), event.profile,
      event.version, ...Array<string>(11).fill("")]
  }
  const { trace } = event
  return [event.action, event.at, event.alias, event.reason, String(trace.revision), trace.profile,
    trace.version, event.key, trace.channel, trace.dishId, trace.group, trace.token,
    trace.menu[0].file, String(trace.menu[0].line), event.before, event.after,
    String(event.supplierChecked), String(event.kitchenChecked)]
}

type Edit = Extract<Finding, { kind: "Change" }>

function correctedRows(table: Table, session: Session) {
  const approved = active(session)
  const byLine = new Map<number, Edit[]>()
  for (const finding of session.findings) {
    if (finding.kind !== "Change" || !approved.has(finding.key) ||
        finding.channel !== table.header.slot || finding.revision !== session.revision) continue
    const line = finding.menu[0].line
    const edits = byLine.get(line) ?? []
    edits.push(finding)
    byLine.set(line, edits)
  }
  return table.rows.map(row => {
    const edits = byLine.get(row.line)
    if (!edits) return row.cells
    const cells = [...row.cells]
    for (const [field, claim] of [["contains", "Contains"], ["may_contain", "May contain"]] as const) {
      const index = table.header.cells.indexOf(field)
      const original = cells[index].trim()
      const tokens = original === "NONE" ? [] : original.split("|")
      const removed = new Set(edits.filter(e => e.observed === claim).map(e => e.token))
      const added = edits.filter(e => e.expected === claim).map(e => e.token).sort()
      if (removed.size || added.length) {
        cells[index] = [...tokens.filter(t => !removed.has(t)), ...added].join("|") || "NONE"
      }
    }
    return cells
  })
}

function quote(value: string) {
  return '"' + value.replaceAll('"', '""') + '"'
}

export function serialize(session: Session, output: Output): Result<string> {
  let header: readonly string[]
  let rows: readonly (readonly string[])[]
  let lines: readonly number[]
  let file: string = output
  if (output === "history.csv") {
    header = historyHeader
    rows = session.history.map(historyRow)
    lines = rows.map((_, index) => index + 2)
  } else {
    const input = session.inputs[output === "website.csv" ? "website" : "delivery"]
    if (!input.ok) return input
    const table = input.value
    file = table.header.file
    header = table.header.cells
    rows = correctedRows(table, session)
    lines = table.rows.map(row => row.line)
  }
  const issues: Issue[] = []
  function check(value: string, line: number, field: string) {
    if (isFormulaLike(value)) issues.push({ file, line, field, code: "formula",
      message: "This value could run as a spreadsheet formula.",
      recovery: "Correct the source value and load the file again." })
  }
  header.forEach((value, index) => check(value, 1, "Column " + (index + 1)))
  rows.forEach((row, index) => row.forEach((value, column) => check(value, lines[index], header[column])))
  const [first, ...rest] = issues
  if (first) return { ok: false, issues: [first, ...rest] }
  const csv = [header, ...rows].map(row => row.map(quote).join(",")).join("\r\n")
  return { ok: true, value: "\uFEFF" + csv + "\r\n" }
}
