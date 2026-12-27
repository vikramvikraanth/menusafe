import { it, expect } from "vitest"
import { parse } from "../src/csv"
import { demo } from "../src/demo-data"
import type { Source } from "../src/types"

const header = "dish_id,dish_name,contains,may_contain"
const row = "B07,Butter Beans,milk,NONE"
function source(raw: string | Uint8Array): Source {
  return { file: "menu.csv", slot: "website",
    bytes: typeof raw === "string" ? new TextEncoder().encode(raw) : raw }
}
function read(input: Source) {
  const result = parse(input)
  if (!result.ok) throw Error(JSON.stringify(result.issues))
  return result.value
}

it.each(["\n", "\r\n", "\r"])("tracks physical lines with separator %j", sep => {
  const raw = ["\uFEFF" + header, ' 007 ,"Café, ""茶"" 🥣' + sep + '豆",NONE,NONE', row, ""].join(sep)
  const table = read(source(raw))
  expect(table.header.cells).toEqual(header.split(","))
  expect(table.rows.map(r => r.line)).toEqual([2, 4])
  expect(table.rows[0].cells).toEqual([" 007 ", 'Café, "茶" 🥣' + sep + "豆", "NONE", "NONE"])
})
it("detects the separator outside quoted cells and counts other embedded breaks", () => {
  const t = read(source(header + '\r\nA,"one\ntwo\rthree",NONE,NONE\r\n' + row))
  expect(t.rows[1].line).toBe(5)
})
it("preserves blanks and column order", () => {
  const t = read(source("contains,dish_name,may_contain,dish_id\nNONE,茶,,001"))
  expect(t.rows[0].cells).toEqual(["NONE", "茶", "", "001"])
  expect(t.issues).toMatchObject([{ line: 2, field: "may_contain" }])
})
it.each([
  ["", "missing"], [header, "missing"], [header + "\n", "missing"],
  ["\uFEFF\uFEFF" + header + "\n" + row, "header"],
  ["dish_id,dish_name,contains,contains\n" + row, "header"],
  [header + ",extra\n" + row, "header"], ["dish_id,dish_name\nA,B", "header"],
  [header + "\n" + row + "\n\n", "width"], [header + "\nA,B,NONE", "width"],
  [header + "\n" + row + ",", "width"], [header + "\n" + row + "\r\n" + row, "syntax"],
  [header + '\nA,a"b,NONE,NONE', "syntax"], [header + '\nA,"abc"x,NONE,NONE', "syntax"],
  [header + '\nA,"abc" ,NONE,NONE', "syntax"], [header + '\nA,"abc,NONE,NONE', "syntax"]
])("rejects broken input %j", (raw, code) => {
  expect(parse(source(raw))).toMatchObject({ ok: false, issues: [{ code }] })
})
it("checks byte size before fatal decoding", () => {
  expect(parse(source(new Uint8Array([0xc3, 0x28])))).toMatchObject({ issues: [{ code: "encoding" }] })
  expect(parse(source(new Uint8Array(2097153).fill(255)))).toMatchObject({ issues: [{ code: "size" }] })
})
it("separates filename and cell warnings from blocking errors", () => {
  const t = read({ ...source(header + '\nA,"  ＝1",NONE,NONE'), file: "@demo.csv" })
  expect(t.issues).toEqual([])
  expect(t.warnings).toMatchObject([{ code: "formula" }, { line: 2, field: "dish_name", code: "formula" }])
  expect(parse(source("=" + header + "\n" + row))).toMatchObject({ issues: [{ code: "header" }, { code: "formula" }] })
})
it("retains the demo evidence lines for B07 across the three slots", () => {
  expect(demo().map(s => read(s).rows.filter(r => r.cells[0] === "B07").map(r => r.line)))
    .toEqual([[8, 9], [3], [5]])
})

it("explains how to correct encoding, separators and blank rows", () => {
  expect(parse(source(new Uint8Array([255])))).toMatchObject({ issues: [{ code: "encoding", message: "Save the file as CSV UTF-8" }] })
  expect(parse(source(header.replaceAll(",", ";")))).toMatchObject({ issues: [{ code: "header", message: "Use commas to separate columns" }] })
  expect(parse(source(header + "\n\n" + row))).toMatchObject({ issues: [{ code: "width", message: "Delete the blank row" }] })
})
