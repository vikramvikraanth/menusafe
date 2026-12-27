import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { decide } from "../src/approval"
import { parse } from "../src/csv"
import { serialize } from "../src/export"
import { UK } from "../src/rules"
import { load } from "../src/session"
import type { Finding, Slot } from "../src/types"

const guide = readFileSync("mock-up-data/README.md", "utf8")
const readme = readFileSync("README.md", "utf8")
const at = "2026-12-28T00:00:00.000Z"
const folders = ["1-all-matching", "2-differences", "3-missing-information"]

function sample(folder: string) {
  function read(slot: Slot) {
    const file = slot + ".csv"
    return parse({ slot, file, bytes: readFileSync("mock-up-data/" + folder + "/" + file) })
  }
  return load(undefined, { recipes: read("recipes"), website: read("website"),
    delivery: read("delivery") }, UK, at)
}

function approve(key: string) {
  return { key, action: "approve" as const, alias: "DemoOwner", reason: "Paneer lists milk",
    at, supplierChecked: true, kitchenChecked: true }
}

function summary(items: Finding[], side: "observed" | "expected") {
  const claims = items.filter(f => f[side] !== "Not declared")
  if (!claims.length) return "Not declared"
  if (claims.every(f => f[side] === "Unknown")) return "Unknown"
  expect(claims.every(f => f[side] === "Contains")).toBe(true)
  return "Contains " + claims.map(f => f.token).sort().join(" and ") + ", otherwise Not declared"
}

it.each(folders)("checks the documented counts and all issue rows for %s", folder => {
  const session = sample(folder)
  const section = guide.split("## " + folder)[1].split("\n## ")[0]
  const rows = section.split(/\r?\n/).filter(line => line.startsWith("| "))
    .map(line => line.split("|").slice(1, -1).map(cell => cell.trim()))
    .filter(row => !["Menu", "Dish"].includes(row[0]) && !row[0].startsWith("---"))
  const counts = []
  const issues = []
  for (const channel of ["website", "delivery"] as const) {
    const menu = channel === "website" ? "Website" : "Delivery"
    const findings = session.findings.filter(f => f.channel === channel)
    const reviews = findings.filter(f => f.kind === "Needs review")
    const dishes = new Set(reviews.map(f => f.dishId))
    const changes = findings.filter(f => f.kind === "Change")
    const matches = findings.filter(f => f.kind === "Match")
    expect(findings).toHaveLength(130)
    counts.push([menu, String(changes.length), String(dishes.size), String(matches.length)])
    for (const id of dishes) {
      const group = reviews.filter(f => f.dishId === id)
      expect(new Set(group.map(f => f.token)).size).toBe(26)
      for (const f of group) expect(decide(session, approve(f.key)).ok).toBe(false)
      issues.push([group[0].recipe[0].cells[1], menu, "All 26",
        summary(group, "observed"), summary(group, "expected"), "Needs review"])
    }
    for (const f of changes) {
      issues.push([f.recipe[0].cells[1], menu, f.token, f.observed, f.expected,
        f.label + (f.requiresChecks ? " (Checks needed)" : "")])
      expect(decide(session, approve(f.key)).ok).toBe(true)
    }
  }
  expect(rows.slice(0, 2)).toEqual(counts)
  expect(rows.slice(2).sort()).toEqual(issues.sort())
  const overview = readme.split("| " + folder + " |")[1].split("\n")[0]
  expect(overview).toContain([
    counts[0][3] + " matches per menu",
    counts[0][1] + " website differences, " + counts[1][1] + " delivery differences",
    counts[0][2] + " dishes to review per menu, " + counts[1][1] + " delivery difference"
  ][folders.indexOf(folder)])
})

it("changes only the documented website cell after approving Paneer wrap milk", () => {
  const session = sample("2-differences")
  const finding = session.findings.find(f => f.channel === "website" &&
    f.recipe[0].cells[1] === "Paneer wrap" && f.token === "milk")!
  const decision = decide(session, { ...approve(finding.key), supplierChecked: false, kitchenChecked: false })
  if (!decision.ok) throw Error(decision.issues[0].message)
  const original = session.inputs.website
  if (!original.ok) throw Error("Invalid website")
  const expected = original.value.rows.map(row => [...row.cells])
  expect(expected[0][2]).toBe("wheat")
  expected[0][2] = "wheat|milk"
  expect(guide).toContain("only **C2** (line 2, contains) changes from `wheat` to `wheat|milk`")
  for (const slot of ["website", "delivery"] as const) {
    const file = slot === "website" ? "website.csv" : "delivery.csv"
    const output = serialize(decision.value, file)
    const input = session.inputs[slot]
    if (!output.ok || !input.ok) throw Error("Invalid " + file)
    const copy = parse({ slot, file, bytes: Buffer.from(output.value) })
    if (!copy.ok) throw Error("Invalid download")
    expect(copy.value.header.cells).toEqual(input.value.header.cells)
    expect(copy.value.rows.map(row => row.cells)).toEqual(slot === "website"
      ? expected : input.value.rows.map(row => row.cells))
  }
})
