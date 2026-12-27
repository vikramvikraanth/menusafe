import { expect, it } from "vitest"
import { active, decide, describeEdit } from "../src/approval"
import { parse } from "../src/csv"
import { demo } from "../src/demo-data"
import { UK } from "../src/rules"
import { load } from "../src/session"
import type { Decision, Session } from "../src/types"

const [recipes, website, delivery] = demo().map(parse)
const inputs = { recipes, website, delivery }
const at = "2026-12-28T00:00:00.000Z"
const initial = load(undefined, inputs, UK, at)
const changes = initial.findings.filter(f => f.kind === "Change")
const omission = changes.find(f => f.dishId === "B07")!
const weakening = changes.find(f => f.requiresChecks)!
const command: Decision = { key: omission.key, action: "approve", alias: "DemoOwner",
  reason: "Butter added", at, supplierChecked: false, kitchenChecked: false }

function accept(session: Session, decision: Decision) {
  const result = decide(session, decision)
  if (!result.ok) throw Error(result.issues[0].message)
  return result.value
}

it("describes the exact field, line and file for all six changes", () => {
  const examples = [
    "Add milk to contains", "Add sesame to may_contain", "Move celery from may_contain to contains",
    "Move sesame from contains to may_contain", "Remove fish from contains", "Remove fish from may_contain"
  ]
  for (const instruction of examples) {
    const finding = changes.find(f => describeEdit(f).startsWith(instruction + " on line "))
    expect(finding).toBeDefined()
    const row = finding!.menu[0]
    expect(describeEdit(finding!)).toBe(instruction + " on line " + row.line + " of " + row.file +
      ". Your original file is not changed.")
  }
})

it("approves one edit, revokes it independently and preserves original rows", () => {
  const first = accept(initial, command)
  expect(active(first).size).toBe(1)
  expect(first.history[0]).toMatchObject({ before: "Not declared", after: "Contains" })
  expect(first.inputs).toBe(initial.inputs)
  expect(initial.history).toEqual([])
  const other = changes.find(f => !f.requiresChecks && f.key !== omission.key)!
  const second = accept(first, { ...command, key: other.key })
  const third = accept(second, { ...command, action: "revoke" })
  expect([...active(third).keys()]).toEqual([other.key])
  expect(third.history[2]).toMatchObject({ before: "Contains", after: "Not declared" })
  expect(decide(first, command).ok).toBe(false)
  expect(decide(third, { ...command, action: "revoke" }).ok).toBe(false)
})

it.each([[false, false], [true, false], [false, true], [true, true]])(
  "requires both checks for weakening (%s, %s)", (supplierChecked, kitchenChecked) => {
    const result = decide(initial, { ...command, key: weakening.key, supplierChecked, kitchenChecked })
    if (supplierChecked && kitchenChecked) expect(result.ok).toBe(true)
    else expect(result).toMatchObject({ ok: false, issues: [{ code: "checks" }] })
    expect(initial.history).toEqual([])
  })

it("blocks unresolved findings and matches", () => {
  for (const finding of initial.findings.filter(f => f.kind !== "Change")) {
    expect(decide(initial, { ...command, key: finding.key }).ok).toBe(false)
  }
})

it("invalidates approvals on replacement and rejects stale keys", () => {
  const approved = accept(initial, command)
  const next = load(approved, inputs, UK, at)
  expect(active(next).size).toBe(0)
  expect(next.history).toHaveLength(2)
  expect(decide(next, command)).toMatchObject({ ok: false, issues: [{ code: "stale" }] })
})

it.each(["", "  ", " =1", "\tName", "\nName", "＋1", "@name"])("rejects invalid decision text %j", value => {
  expect(decide(initial, { ...command, alias: value }).ok).toBe(false)
  expect(decide(initial, { ...command, reason: value }).ok).toBe(false)
})
