import { expect, it } from "vitest"
import Papa from "papaparse"
import { decide } from "../src/approval"
import { parse } from "../src/csv"
import { demo } from "../src/demo-data"
import { serialize } from "../src/export"
import { UK } from "../src/rules"
import { load } from "../src/session"
import type { Output, Session } from "../src/types"

const [recipes, website, delivery] = demo().map(parse)
const at = "2026-12-28T00:00:00Z"
const initial = load(undefined, { recipes, website, delivery }, UK, at)
const key = initial.findings.find(f => f.dishId === "B07" && f.kind === "Change")!.key
const decision = { key, action: "approve" as const, alias: "DemoOwner", reason: 'Butter, "new"\nrecipe',
  at, supplierChecked: false, kitchenChecked: false }

it.each(["website.csv", "delivery.csv", "history.csv"] as const)("writes exactly one UTF-8 BOM in %s", name => {
  const result = serialize(initial, name)
  if (!result.ok) throw Error("Export failed")
  const bytes = new TextEncoder().encode(result.value)
  expect([...bytes.slice(0, 4)]).toEqual([0xef, 0xbb, 0xbf, 34])
  if (name === "history.csv") return
  const slot = name === "website.csv" ? "website" : "delivery"
  const imported = parse({ slot, file: name, bytes })
  expect(imported).toEqual(initial.inputs[slot])
})

it("round-trips accented text and quoted cells through the importer", () => {
  const source = { slot: "website" as const, file: "website.csv",
    bytes: new TextEncoder().encode('dish_id,dish_name,contains,may_contain\nA,"Café, ""tea""",NONE,NONE') }
  const original = parse(source)
  const result = serialize({ ...initial, inputs: { ...initial.inputs, website: original } }, "website.csv")
  if (!result.ok) throw Error("Export failed")
  expect(parse({ ...source, bytes: new TextEncoder().encode(result.value) })).toEqual(original)
})

function csv(session: Session, name: Output) {
  const result = serialize(session, name)
  if (!result.ok) throw Error(result.issues[0].message)
  expect(result.value.endsWith("\r\n")).toBe(true)
  return Papa.parse<string[]>(result.value, { skipEmptyLines: true }).data
}

it("changes only the approved delivery claim and preserves quoted history", () => {
  const result = decide(initial, decision)
  if (!result.ok) throw Error("Approval failed")
  const session = result.value
  expect(csv(session, "website.csv")).toEqual(csv(initial, "website.csv"))
  const expected = csv(initial, "delivery.csv")
  expected[4][2] = "milk"
  expect(csv(session, "delivery.csv")).toEqual(expected)
  const history = csv(session, "history.csv")
  expect(history[1][3]).toBe(decision.reason)
  expect(history[1].slice(8, 16)).toEqual(["delivery", "B07", "milk", "milk",
    "delivery.csv", "5", "Not declared", "Contains"])
  const revoked = decide(session, { ...decision, action: "revoke" })
  if (!revoked.ok) throw Error("Revocation failed")
  expect(csv(revoked.value, "delivery.csv")).toEqual(csv(initial, "delivery.csv"))
  const replacement = load(session, initial.inputs, UK, at)
  expect(csv(replacement, "delivery.csv")).toEqual(csv(initial, "delivery.csv"))
  expect(csv(replacement, "history.csv")[2]).toHaveLength(18)
})

it.each(["=", "+", "-", "@", "  =1", "\t", "\r", "\n", "＝", "＋", "－", "＠"])(
  "blocks formula prefixes %j in each output independently", prefix => {
    for (const slot of ["website", "delivery"] as const) {
      const input = initial.inputs[slot]
      if (!input.ok) throw Error("Invalid fixture")
      const rows = input.value.rows.map((row, i) => i ? row : { ...row, cells: [prefix, ...row.cells.slice(1)] })
      const session = { ...initial, inputs: { ...initial.inputs, [slot]: { ok: true as const, value: { ...input.value, rows } } } }
      expect(serialize(session, slot === "website" ? "website.csv" : "delivery.csv"))
        .toMatchObject({ ok: false, issues: [{ line: 2, field: "dish_id", code: "formula" }] })
      expect(serialize(session, slot === "website" ? "delivery.csv" : "website.csv").ok).toBe(true)
    }
    const result = decide(initial, decision)
    if (!result.ok) throw Error("Approval failed")
    const history = result.value.history.map(event => ({ ...event, reason: prefix }))
    expect(serialize({ ...result.value, history }, "history.csv"))
      .toMatchObject({ ok: false, issues: [{ field: "reason", code: "formula" }] })
    expect(decide(initial, { ...decision, reason: prefix }).ok).toBe(false)
  })

it("checks headers and blocks a missing menu", () => {
  if (!website.ok) throw Error("Invalid fixture")
  const header = { ...website.value.header, cells: ["=id", ...website.value.header.cells.slice(1)] }
  const inputs = { ...initial.inputs, website: { ok: true as const, value: { ...website.value, header } } }
  expect(serialize({ ...initial, inputs }, "website.csv")).toMatchObject({ issues: [{ line: 1, code: "formula" }] })
  const missing = parse({ ...demo()[1], bytes: new Uint8Array() })
  expect(serialize({ ...initial, inputs: { ...inputs, website: missing } }, "website.csv").ok).toBe(false)
})
