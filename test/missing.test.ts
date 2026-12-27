import { expect, it } from "vitest"
import { decide } from "../src/approval"
import { parse } from "../src/csv"
import { serialize } from "../src/export"
import { UK } from "../src/rules"
import { load } from "../src/session"
import type { Inputs, Slot } from "../src/types"

const recipe = "dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis\nB07,Beans,I1,Butter,DEMO,milk,NONE,YES,NONE,NONE,NONE"
const menu = "dish_id,dish_name,contains,may_contain\nB07,Beans,NONE,NONE"
const at = "2026-12-28T00:00:00Z"
function read(slot: Slot, text: string) {
  return parse({ slot, file: slot + ".csv", bytes: new TextEncoder().encode(text) })
}
const inputs: Inputs = { recipes: read("recipes", recipe), website: read("website", menu), delivery: read("delivery", menu) }

function verify(slot: Slot, text: string) {
  const session = load(undefined, { ...inputs, [slot]: read(slot, text) }, UK, at)
  const affected = session.findings.filter(f => slot === "recipes" || f.channel === slot)
  expect(affected.length).toBeGreaterThan(0)
  for (const f of affected) {
    expect(f.kind).toBe("Needs review")
    expect(f.reason).not.toMatch(/\bsafe\b/i)
    expect(decide(session, { action: "approve", key: f.key, alias: "DemoOwner", reason: "Check",
      at, supplierChecked: true, kitchenChecked: true }).ok).toBe(false)
  }
  expect(session.history).toEqual([])
  if (slot !== "recipes") {
    expect(session.findings.some(f => f.channel !== slot && f.kind === "Change" && f.token === "milk")).toBe(true)
  }
  for (const name of ["website.csv", "delivery.csv"] as const) {
    const result = serialize(session, name)
    if (result.ok) expect(result.value).not.toContain('"milk"')
  }
}

for (const slot of ["recipes", "website", "delivery"] as const) {
  const [header, row] = (slot === "recipes" ? recipe : menu).split("\n")
  for (const [index, field] of header.split(",").entries()) {
    it(slot + " blocks an empty " + field, () => {
      const cells = row.split(",")
      cells[index] = ""
      verify(slot, header + "\n" + cells.join(","))
    })
  }
  it(slot + " blocks duplicate keys", () => verify(slot, header + "\n" + row + "\n" + row))
  it(slot + " blocks a missing file", () => verify(slot, ""))
  it(slot + " blocks an unknown token", () => verify(slot, header + "\n" + row.replace("NONE", "unknown")))
}

it("blocks an unassessed ingredient even when milk is documented", () => {
  verify("recipes", recipe + "\nB07,Beans,I2,Unknown,DEMO-2,NONE,NONE,NO,NONE,NONE,NONE")
})
