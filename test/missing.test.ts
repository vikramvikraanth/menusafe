import { expect, it } from "vitest"
import { groupedClaim } from "../src/review"
import { unmatchedRows } from "../src/files"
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

it("42 keeps unmatched physical lines and original cells out of the join", () => {
  const website = read("website", menu + '\n,"Beans, hot",milk,NONE\n  ,Beans,NONE,NONE')
  if (!website.ok) throw Error("Expected parsed rows")
  expect(unmatchedRows(website.value).map(row => [row.line, ...row.cells])).toEqual([
    [3, "", "Beans, hot", "milk", "NONE"], [4, "  ", "Beans", "NONE", "NONE"]
  ])
  const session = load(undefined, { ...inputs, website }, UK, at)
  expect(session.findings.every(f => f.dishId === "B07")).toBe(true)
  expect(session.findings.filter(f => f.channel === "website").every(f => f.kind === "Needs review")).toBe(true)
})

it("43 lists documented states and retains known presence with uncertainty", () => {
  const recipes = read("recipes", recipe.replace("milk,NONE", "milk,eggs"))
  const website = read("website", menu.replace("NONE,NONE", "fish,wheat"))
  const group = (data: Inputs) => load(undefined, data, UK, at).findings.filter(f => f.channel === "website")
  const incomplete = group({ ...inputs, website, recipes: read("recipes", recipe.replace("YES", "NO")) })
  expect(groupedClaim(incomplete, "expected")).toBe("Unknown. Known allergens: milk")
  expect(groupedClaim(incomplete, "observed")).toBe("Contains fish. May contain wheat")
  const missing = group({ ...inputs, recipes, website: read("website", "") })
  expect(groupedClaim(missing, "expected")).toBe("Contains milk. May contain eggs")
  expect(groupedClaim(missing, "observed")).toBe("Unknown")
})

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
