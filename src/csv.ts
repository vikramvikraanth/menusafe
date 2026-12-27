import Papa from "papaparse"
import { isFormulaLike } from "./formula"
import type { Issue, Result, Row, Source, Table } from "./types"

const menu = ["dish_id", "dish_name", "contains", "may_contain"]
const recipe = [...menu, "ingredient_id", "ingredient_name", "source_ref", "complete",
  "so2_value", "so2_unit", "so2_basis"]

// Papa tolerates some misplaced quotes. Validate boundaries before decoding cells.
type Separator = "\r" | "\n" | "\r\n"
function inspect(text: string): { newline: Separator } | { line: number } {
  let newline: Separator | undefined
  let quoted = false
  let atStart = true
  let line = 1
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        i++
        continue
      }
      if (!quoted && !atStart) return { line }
      quoted = !quoted
      if (!quoted && i + 1 < text.length && !",\r\n".includes(text[i + 1])) return { line }
    }
    if (c === "\r" || c === "\n") {
      const separator = c === "\r" && text[i + 1] === "\n" ? "\r\n" : c
      i += separator.length - 1
      if (!quoted) {
        newline ||= separator
        if (separator !== newline) return { line }
      }
      line++
    }
    atStart = !quoted && ",\r\n".includes(c)
  }
  return quoted ? { line } : { newline: newline || "\n" }
}

function readRows(source: Source, text: string, newline: Separator): Result<Row[]> {
  const rows: Row[] = []
  let offset = 0
  let line = 1
  let errorLine: number | undefined
  Papa.parse<string[]>(text, {
    delimiter: ",", newline, header: false, dynamicTyping: false, fastMode: false,
    skipEmptyLines: false, quoteChar: '"', escapeChar: '"',
    step({ data, meta, errors }, parser) {
      if (errors.length) {
        errorLine = line
        parser.abort()
        return
      }
      if (offset === text.length && text.endsWith(newline)) return
      rows.push({ slot: source.slot, file: source.file, line, cells: data })
      line += text.slice(offset, meta.cursor).match(/\r\n|\r|\n/g)?.length ?? 0
      offset = meta.cursor
    }
  })
  if (errorLine) return failure(source, "syntax", "Could not read CSV record", errorLine)
  return { ok: true, value: rows }
}

function failure(source: Source, code: Issue["code"], message: string, line?: number): Result<never> {
  return { ok: false, issues: [{ file: source.file, line, code, message,
    recovery: "Correct the CSV and load it again." }] }
}

export function parse(source: Source): Result<Table> {
  const { file, slot, bytes } = source
  if (bytes.byteLength > 2 * 1024 * 1024) return failure(source, "size", "CSV exceeds 2 MiB")
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return failure(source, "encoding", "Save the file as CSV UTF-8")
  }
  if (!text) return failure(source, "missing", "Empty file")
  // TextDecoder consumed the first BOM. Papa would silently strip a second one.
  if (text.startsWith("\uFEFF")) return failure(source, "header", "Repeated UTF-8 BOM", 1)
  const format = inspect(text)
  if ("line" in format) return failure(source, "syntax", "Invalid quotes or line endings", format.line)
  const records = readRows(source, text, format.newline)
  if (!records.ok) return records
  const [header, ...rows] = records.value
  const expected = slot === "recipes" ? recipe : menu
  const warnings: Issue[] = []
  const issues: Issue[] = []
  function warn(raw: string, line?: number, field?: string) {
    if (isFormulaLike(raw)) warnings.push({ code: "formula", file, line, field,
      message: line ? "This cell could run as a spreadsheet formula." : "This filename could act as a formula in history.",
      recovery: "Rename the file or correct the cell and reimport." })
  }
  warn(file)
  header.cells.forEach(name => warn(name, 1, name))
  if (header.cells.length !== expected.length || !expected.every(name => header.cells.includes(name))) {
    return { ok: false, issues: [{ file, code: "header", line: 1, message: header.cells.length === 1 && header.cells[0].includes(";") ? "Use commas to separate columns" : "Expected each column once",
      recovery: "Use the template columns and reimport." }, ...warnings] }
  }
  if (!rows.length) return failure(source, "missing", "No data rows")
  for (const row of rows) {
    if (row.cells.length !== header.cells.length) return failure(source, "width", row.cells.length === 1 && !row.cells[0].trim() ? "Delete the blank row" : "Wrong column count", row.line)
    row.cells.forEach((raw, index) => {
      const field = header.cells[index]
      warn(raw, row.line, field)
      if (!raw.trim()) issues.push({ code: "missing", file, line: row.line, field,
        message: "Missing " + field, recovery: "Supply the documented value and reimport." })
    })
  }
  return { ok: true, value: { header, rows, warnings, issues } }
}
