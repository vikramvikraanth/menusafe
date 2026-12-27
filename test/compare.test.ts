import { expect, it } from "vitest"
import { compare } from "../src/compare"
import { parse } from "../src/csv"
import { demo } from "../src/demo-data"
import { UK } from "../src/rules"
import type { Inputs, Slot } from "../src/types"

function input(slot: Slot, raw: string) {
  return parse({ slot, file: slot + ".csv", bytes: new TextEncoder().encode(raw) })
}
const recipeHeader = "dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis\n"
const menuHeader = "dish_id,dish_name,contains,may_contain\n"
const milk = "B07,Beans,I1,Butter,DEMO,milk,NONE,YES,NONE,NONE,NONE"
const menu = "B07,Beans,milk,NONE"
function inputs(recipe = milk, website = menu, delivery = menu): Inputs {
  return { recipes: input("recipes", recipeHeader + recipe),
    website: input("website", menuHeader + website), delivery: input("delivery", menuHeader + delivery) }
}

const states = ["Contains", "May contain", "Not declared"]
const cells = ["milk,NONE", "NONE,milk", "NONE,NONE"]
const labels = [
  ["Match", "Understated presence", "Omission"],
  ["Overstated presence", "Match", "Missing precaution"],
  ["Possible over-declaration", "Unsupported precaution", "Match"]
]
for (const channel of ["website", "delivery"] as const) {
  for (const [r, expected] of states.entries()) {
    for (const [m, observed] of states.entries()) {
      it(channel + " expects " + expected + " and reports " + observed, () => {
        const recipe = milk.replace("milk,NONE", cells[r])
        const claim = menu.replace("milk,NONE", cells[m])
        const data = inputs(recipe, channel === "website" ? claim : menu, channel === "delivery" ? claim : menu)
        const f = compare(data, UK, 3).find(x => x.channel === channel && x.token === "milk")!
        expect(f).toMatchObject({ observed, expected, revision: 3, group: "milk", dishId: "B07" })
        expect(JSON.parse(f.key)).toEqual([3, "UK", UK.version, channel, "B07", "milk", "milk", [2], observed, expected])
        expect(f.recipe.map(x => x.line)).toEqual([2])
        expect(f.menu.map(x => x.slot)).toEqual([channel])
        if (r === m) expect(f.kind).toBe("Match")
        else expect(f).toMatchObject({ kind: "Change", label: labels[r][m], requiresChecks: m < r })
      })
    }
  }
}

it("traces the Butter Beans omission and independent website match", () => {
  const [recipes, website, delivery] = demo().map(parse)
  const all = compare({ recipes, website, delivery }, UK, 1)
  expect(new Set(all.map(f => f.key)).size).toBe(all.length)
  const pair = all.filter(f => f.dishId === "B07" && f.token === "milk")
  expect(pair.find(f => f.channel === "website")).toMatchObject({ kind: "Match", menu: [{ line: 3 }] })
  expect(pair.find(f => f.channel === "delivery")).toMatchObject({
    kind: "Change", label: "Omission", menu: [{ line: 5 }], recipe: [{ line: 8 }, { line: 9 }]
  })
})

it("joins trimmed IDs only and keeps case and leading zeroes", () => {
  const all = compare(inputs(milk, "  B07 ,Different,milk,NONE", "b07,Beans,milk,NONE\n007,Beans,NONE,NONE"), UK, 1)
  expect(all.find(f => f.channel === "website" && f.dishId === "B07")?.kind).toBe("Match")
  expect(new Set(all.map(f => f.dishId))).toEqual(new Set(["B07", "b07", "007"]))
  expect(all.filter(f => f.channel === "delivery").every(f => f.kind === "Needs review")).toBe(true)
})

it("preserves known presence when a second ingredient lacks an assessment", () => {
  const incomplete = milk + "\nB07,Beans,I2,Beans,DEMO,NONE,,YES,NONE,NONE,NONE"
  const pair = compare(inputs(incomplete), UK, 1).filter(f => f.token === "milk")
  expect(pair).toHaveLength(2)
  for (const f of pair) {
    expect(f).toMatchObject({ kind: "Needs review", observed: "Contains", expected: "Unknown",
      knownPresence: [{ line: 2 }] })
    if (f.kind === "Needs review") expect(f.issues).toContainEqual(expect.objectContaining({ line: 3, field: "may_contain" }))
  }
})

it.each([milk, milk.replace("Beans,I1", "Other,I2")])("blocks ambiguous recipe rows %s", second => {
  const all = compare(inputs(milk + "\n" + second), UK, 1)
  expect(all.every(f => f.kind === "Needs review" && f.recipe.length === 2)).toBe(true)
})

it.each(["", menu + "\n" + menu, "B07,Beans,,NONE", "B07,Beans,milk,milk", "B07,Beans,nuts,NONE",
  "B07,Beans,NONE|milk,NONE", "B07,Beans,milk|milk,NONE", "B07,,milk,NONE", menu + "\n,Beans,NONE,NONE"])(
  "isolates delivery gaps %j", delivery => {
    const all = compare(inputs(milk, menu, delivery), UK, 1)
    expect(all.filter(f => f.channel === "website").every(f => f.kind === "Match")).toBe(true)
    const affected = all.filter(f => f.channel === "delivery")
    expect(affected.length).toBeGreaterThan(0)
    expect(affected.every(f => f.kind === "Needs review")).toBe(true)
    if (delivery === menu + "\n" + menu) expect(affected[0].menu.map(r => r.line)).toEqual([2, 3])
  })

it("retains missing file errors for both menus", () => {
  const all = compare({ ...inputs(), recipes: { ok: false, issues: [
    { code: "missing", file: "recipes.csv", message: "Load recipes", recovery: "Reimport" }
  ] } }, UK, 1)
  expect(all.length).toBeGreaterThan(0)
  expect(all.every(f => f.kind === "Needs review" && !f.recipe.length && f.issues[0].file === "recipes.csv")).toBe(true)
})

it("distinguishes individual tree nuts with reordered headers", () => {
  const all = compare({ ...inputs(milk.replace("milk", "almond")),
    website: input("website", "contains,dish_id,may_contain,dish_name\ncashew,B07,NONE,Beans")
  }, UK, 1).filter(f => f.channel === "website" && f.kind === "Change")
  expect(all).toMatchObject([{ token: "almond", label: "Omission" },
    { token: "cashew", label: "Possible over-declaration" }])
})

it("keeps local issues on the affected dish but blocks a slot with an unassigned row", () => {
  const extra = "\nC,Other,I2,Oil,DEMO,NONE,NONE,YES,NONE,NONE,NONE"
  const second = "\nC,Other,NONE,NONE"
  const data = inputs(milk + extra, "B07,Beans,,NONE" + second, menu + second)
  const all = compare(data, UK, 1)
  expect(all.filter(f => f.dishId === "C").every(f => f.kind === "Match")).toBe(true)
  const unassigned = inputs(milk + extra.replace("C,", ","), menu, menu)
  expect(compare(unassigned, UK, 1).every(f => f.kind === "Needs review")).toBe(true)
})

it("preserves a multiline menu's physical source line in the finding key", () => {
  const data = inputs(milk, 'X,"More\nbeans",NONE,NONE\nB07,Beans,NONE,NONE')
  const f = compare(data, UK, 4).find(x => x.channel === "website" && x.dishId === "B07" && x.token === "milk")!
  expect(f.menu[0].line).toBe(4)
  expect(JSON.parse(f.key)[7]).toEqual([4])
})
