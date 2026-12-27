import { expect, it } from "vitest"
import { beginRead, finishRead, load } from "../src/session"
import { parse } from "../src/csv"
import { demo } from "../src/demo-data"
import { UK } from "../src/rules"

const [recipes, website, delivery] = demo().map(parse)
const inputs = { recipes, website, delivery }
const at = "2026-12-28T00:00:00Z"
const initial = { current: undefined, generation: 0, pending: false }

it("accepts only the latest pending read once", () => {
  const first = beginRead(initial)
  const second = beginRead(first)
  const next = finishRead(second, second.generation, inputs, UK, at)
  expect(next.current?.revision).toBe(1)
  expect(next.current?.history).toEqual([])
  expect(finishRead(next, first.generation, inputs, UK, at)).toBe(next)
  expect(finishRead(next, second.generation, inputs, UK, at)).toBe(next)
  expect(finishRead(second, first.generation, inputs, UK, at)).toBe(second)
})

it("retains history and replaces invalid inputs without mutating earlier revisions", () => {
  const first = load(undefined, inputs, UK, at)
  const invalid = parse({ ...demo()[0], bytes: new Uint8Array() })
  const next = load(first, { ...inputs, recipes: invalid }, UK, at)
  expect(next.findings.every(f => f.kind === "Needs review")).toBe(true)
  expect(first.history).toEqual([])
  expect(next.history).toMatchObject([{ action: "reset", revision: 2 }])
  const switched = load(next, inputs, { ...UK, profile: "IN" }, at)
  expect(switched.history).toMatchObject([{ revision: 2 }, { revision: 3, profile: "IN" }])
})
