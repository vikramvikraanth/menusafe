import { isFormulaLike } from "./formula"
import type { Decision, Finding, Issue, Result, Session } from "./types"

export function describeEdit(finding: Extract<Finding, { kind: "Change" }>): string {
  const { token, label } = finding
  const { file, line } = finding.menu[0]
  const instructions = {
    "Omission": "Add " + token + " to contains",
    "Missing precaution": "Add " + token + " to may_contain",
    "Understated presence": "Move " + token + " from may_contain to contains",
    "Overstated presence": "Move " + token + " from contains to may_contain",
    "Possible over-declaration": "Remove " + token + " from contains",
    "Unsupported precaution": "Remove " + token + " from may_contain"
  }
  return instructions[label] + " on line " + line + " of " + file + ". Your original file is not changed."
}

export function active(session: Session): ReadonlyMap<string, Decision> {
  const edits = new Map<string, Decision>()
  for (const event of session.history) {
    if (event.action === "reset") edits.clear()
    else if (event.action === "revoke") edits.delete(event.key)
    else edits.set(event.key, event)
  }
  return edits
}

function reject(code: Issue["code"], message: string, field?: string): Result<never> {
  return { ok: false, issues: [{ code, message, field, file: "history.csv",
    recovery: "Review the current finding and correct the decision details." }] }
}

export function decide(session: Session, command: Decision): Result<Session> {
  const finding = session.findings.find(item => item.key === command.key)
  if (!finding || finding.revision !== session.revision || finding.profile !== session.rules.profile ||
      finding.version !== session.rules.version) {
    return reject("stale", "Select a finding from the current comparison.")
  }
  if (finding.kind !== "Change") return reject("decision", "Only a proposed change can be approved.")
  if (command.action !== "approve" && command.action !== "revoke") {
    return reject("decision", "Choose approval or revocation.")
  }
  const approving = command.action === "approve"
  if (active(session).has(command.key) === approving) {
    return reject("decision", approving ? "Already approved." : "There is no active approval.")
  }
  for (const field of ["alias", "reason"] as const) {
    const value = command[field]
    if (isFormulaLike(value)) return reject("formula", "Remove the spreadsheet formula prefix.", field)
    if (!value.trim()) return reject("decision", "Enter a fictional alias and a reason.", field)
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(command.at) ||
      !Number.isFinite(Date.parse(command.at)) ||
      new Date(command.at).toISOString() !== command.at.replace(/Z$/, command.at.includes(".") ? "Z" : ".000Z")) {
    return reject("decision", "Use a valid UTC timestamp.", "at")
  }
  if (approving && finding.requiresChecks && !(command.supplierChecked && command.kitchenChecked)) {
    return reject("checks", "Confirm both supplier and kitchen checks before weakening the warning.")
  }
  const entry = { ...command, trace: finding,
    before: approving ? finding.observed : finding.expected,
    after: approving ? finding.expected : finding.observed }
  return { ok: true, value: { ...session, history: [...session.history, entry] } }
}
