import { expect, it } from "vitest"
import { derive, UK } from "../src/rules"
import type { Row, Table } from "../src/types"

const fields = "dish_id dish_name ingredient_id ingredient_name source_ref contains may_contain complete so2_value so2_unit so2_basis".split(" ")
const header: Row = { file: "recipes.csv", slot: "recipes", line: 1, cells: fields }
type Values = Record<string, string>
function table(...ingredients: Values[]): Table {
  const rows = ingredients.map((values, i) => {
    const base: Values = { dish_id: " B07 ", dish_name: "Beans", ingredient_id: "I" + i,
      ingredient_name: "Butter", source_ref: "DEMO", contains: "NONE", may_contain: "NONE",
      complete: "YES", so2_value: "NONE", so2_unit: "NONE", so2_basis: "NONE", ...values }
    return { ...header, line: i + 2, cells: fields.map(f => base[f]) }
  })
  return { header, rows, warnings: [], issues: [] }
}
const measure = (so2_value: string, so2_unit = "mg/kg") => ({ so2_value, so2_unit, so2_basis: "FINISHED" })
function evidence(token: string, ...ingredients: Values[]) {
  return derive(table(...ingredients), "B07", UK).find(e => e.token === token)!
}

const groups = {
  cereals: "wheat spelt khorasan rye barley oats",
  tree_nuts: "almond brazil_nut cashew hazelnut macadamia pecan pistachio walnut",
  celery: "celery", crustaceans: "crustaceans", eggs: "eggs", fish: "fish", lupin: "lupin",
  milk: "milk", molluscs: "molluscs", mustard: "mustard", peanuts: "peanuts",
  sesame: "sesame", soybeans: "soybeans", sulphites: "sulphites"
}
it("covers exactly fourteen groups", () => expect(UK.groups.size).toBe(14))
for (const [group, members] of Object.entries(groups)) {
  for (const token of members.split(" ")) {
    it("assesses " + token + " only from evidence", () => {
      const row = { contains: token, ...(token === "sulphites" ? measure("11") : {}) }
      expect(evidence(token, row)).toMatchObject({ group, state: "Contains" })
      expect(evidence(token, {})).toMatchObject({ group, state: "Not declared" })
      expect(evidence(token, { may_contain: token }).state).toBe("May contain")
    })
  }
}

for (const unit of ["mg/kg", "mg/L"]) {
  it.each(["9.9", "10", "010.000", "10.000000000000000001", "10.1"])("checks " + unit + " at %s", value => {
    const result = evidence("sulphites", { contains: "sulphites", ...measure(value, unit) })
    expect(result.state).toBe(["9.9", "10", "010.000"].includes(value) ? "Not declared" : "Contains")
    expect(result.knownPresence).toHaveLength(1)
  })
}

it("keeps assessed precautions below threshold", () => {
  expect(evidence("sulphites", { ...measure("10"), contains: "sulphites" },
    { ...measure("10"), may_contain: "sulphites" }).state).toBe("May contain")
})

it("keeps distinct members and prioritises presence across ingredients", () => {
  const input = table({ contains: "milk|soybeans|almond" }, { may_contain: "milk|cashew" })
  const result = derive(input, " B07 ", UK)
  expect(result.filter(e => e.state === "Contains").map(e => e.token).sort()).toEqual(["almond", "milk", "soybeans"])
  expect(result.find(e => e.token === "cashew")?.state).toBe("May contain")
  expect(derive(input, "b07", UK).every(e => e.state === "Unknown")).toBe(true)
})

it.each([...fields.map(field => ({ [field]: "" })), { complete: "NO" }, { contains: "nuts" },
  { contains: "milk|NONE" }, { contains: "milk|milk" }, { contains: "milk", may_contain: "milk" },
  { ingredient_id: "I0" }, { dish_name: "Different" }, { contains: "sulphites" }])(
  "keeps known milk while blocking incomplete evidence %j", values => {
    const input = table({ contains: "milk" }, values)
    const milk = derive(input, "B07", UK).find(e => e.token === "milk")!
    expect(milk.state).toBe("Unknown")
    expect(milk.knownPresence[0]).toBe(input.rows[0])
    expect(milk.issues[0].line).toBe(3)
  })

it.each([measure("-1"), measure("1e2"), measure("11", "ppm"), { ...measure("11"), so2_basis: "INGREDIENT" }])(
  "rejects invalid measurements %j", values => {
    expect(evidence("sulphites", { contains: "sulphites", ...values }).state).toBe("Unknown")
  })
it("requires consistent measurements", () => {
  expect(evidence("sulphites", measure("11"), measure("9")).state).toBe("Unknown")
})

it("cites the finished dish when only its measurement confirms sulphites", () => {
  const input = table({ contains: "NONE", ...measure("11") })
  const result = derive(input, "B07", UK).find(e => e.token === "sulphites")!
  expect(result.state).toBe("Contains")
  expect(result.knownPresence).toEqual([input.rows[0]])
})
