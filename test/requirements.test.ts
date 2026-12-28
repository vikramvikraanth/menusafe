import { execFileSync } from "node:child_process"
import { readFileSync, statSync } from "node:fs"
import { expect, it } from "vitest"

it("resolves every requirement source and exact test title", () => {
  const list = (cli: string, ...args: string[]) =>
    execFileSync(process.execPath, ["node_modules/" + cli, ...args], { encoding: "utf8" })
      .split(/\r?\n/)
  const unit = list("vitest/vitest.mjs", "list", "--no-staticParse")
  const browser = list("@playwright/test/cli.js", "test", "--list")
  const rows = readFileSync("docs/requirements.md", "utf8").split(/\r?\n/).filter(line => line.startsWith("|")).slice(2)
  expect(rows.length).toBeGreaterThan(0)
  for (const row of rows) {
    const [, requirement, sources, checks] = row.split("|").map(cell => cell.trim())
    for (const cell of [sources, checks]) {
      for (const item of cell.split("<br>")) {
        if (/^(Manual|Untested|Unimplemented)\b/.test(item)) continue
        const link = item.match(/^\[([^\]]+)\]\(\.\.\/([^)]+)\)(?: > (.+))?$/)
        expect(link, requirement).not.toBeNull()
        const [, label, file, title] = link!
        expect(label).toBe(file)
        expect(statSync(file).isFile()).toBe(true)
        if (cell === sources) continue
        expect(title, requirement).toBeTruthy()
        if (file.startsWith("e2e/")) {
          expect(browser.some(line => line.includes("› " + file.slice(4) + ":") && line.endsWith("› " + title)), item).toBe(true)
        } else {
          expect(unit, item).toContain(file + " > " + title)
        }
      }
    }
  }
})
