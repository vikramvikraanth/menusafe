import { expect, test } from "@playwright/test"
import type { Page, TestInfo } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { writeFile } from "node:fs/promises"

async function scan(page: Page, info: TestInfo, state: string) {
  await expect(page).toHaveURL("http://127.0.0.1:4173/menusafe/")
  await expect(page.getByRole("heading", { name: "MenuSafe", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Load demo" })).toBeEnabled()
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
  const report = info.outputPath(state + ".json")
  await writeFile(report, JSON.stringify(result, null, 2))
  await info.attach(state + ".json", { path: report, contentType: "application/json" })
  expect(result.passes.length + result.incomplete.length + result.violations.length).toBeGreaterThan(0)
  expect(result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

for (const width of [1280, 320]) {
  test.describe("Accessibility at " + width, () => {
    test.use({ viewport: { width, height: 800 } })

    test("checks keyboard focus and WCAG 2.2 AA across the review flow", async ({ page }, info) => {
      await page.goto("./")
      const load = page.getByRole("button", { name: "Load demo" })
      await scan(page, info, "start")
      await page.keyboard.press("Tab")
      await expect(load).toBeFocused()
      await expect(load).toHaveCSS("outline-width", "3px")
      await page.keyboard.press("Enter")
      await expect(page.getByRole("table").first()).toBeVisible()
      if (width === 1280) {
        await expect(page.getByRole("region", { name: "Downloads" })).toBeInViewport({ ratio: 1 })
      }
      await scan(page, info, "demo")
      const disclosure = page.getByRole("row").filter({ hasText: "B07" }).filter({ hasText: "delivery" })
        .first().getByRole("button")
      await disclosure.focus()
      await page.keyboard.press("Space")
      await expect(disclosure).toHaveAttribute("aria-expanded", "true")
      await expect(disclosure).toBeFocused()
      await scan(page, info, "evidence")
      const form = page.getByRole("form", { name: "B07 delivery milk" })
      await form.getByLabel("Name (made up for the demo)").fill("Sam")
      await form.getByLabel(/Reason for/).fill("Butter added")
      await page.keyboard.press("Tab")
      const submit = form.getByRole("button", { name: "Approve correction" })
      await expect(submit).toBeFocused()
      const bar = page.getByRole("region", { name: "Downloads" })
      const focused = (await submit.boundingBox())!
      expect(focused.y).toBeGreaterThanOrEqual(0)
      expect(focused.y + focused.height).toBeLessThanOrEqual(Math.min(800, (await bar.boundingBox())!.y))
      await form.getByRole("button", { name: "Approve correction" }).press("Enter")
      await expect(form.getByRole("status")).toHaveText("Approved by Sam: Butter added")
      await scan(page, info, "approved")
      await load.press("Enter")
      await expect(page.getByRole("alert").filter({ hasText: "Loading new files" })).toBeFocused()
      await scan(page, info, "warning")
      await page.getByRole("button", { name: "Keep working" }).press("Enter")
      await expect(load).toBeFocused()
      await expect(form.getByRole("status")).toBeVisible()
      await page.getByRole("button", { name: /Checks needed/ }).first().press("Enter")
      const checks = page.getByRole("group", { name: /Confirm both checks/ })
      for (const label of ["Supplier checked", "Kitchen checked"]) {
        await expect(checks.getByRole("checkbox", { name: label })).not.toBeChecked()
        expect((await checks.getByText(label).boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
      const weakening = page.getByRole("form").filter({ has: checks })
      await weakening.getByLabel(/Reason for/).fill("Review the warning")
      await weakening.getByRole("button", { name: "Approve correction" }).press("Enter")
      await expect(weakening.getByRole("alert")).toContainText("Confirm both supplier and kitchen checks")
      await expect(weakening.getByRole("alert")).toBeFocused()
      await scan(page, info, "checks-error")
      await checks.getByRole("checkbox", { name: "Supplier checked" }).check()
      await checks.getByRole("checkbox", { name: "Kitchen checked" }).check()
      await scan(page, info, "both-checks")
    })

    test("announces a rejected file and keeps the recovery instructions visible", async ({ page }, info) => {
      await page.goto("./")
      await page.getByLabel("Recipes", { exact: true }).setInputFiles({
        name: "bad.csv", mimeType: "text/csv", buffer: Buffer.from([255])
      })
      await page.getByRole("button", { name: "Compare files" }).click()
      await expect(page.getByRole("status")).toContainText("Could not load bad.csv")
      await expect(page.getByText(/Save the file as CSV UTF-8/).first()).toBeVisible()
      await scan(page, info, "file-error")
    })
  })
}

test("keeps the desktop download bar clear of evidence and keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("./")
  await page.getByRole("button", { name: "Load demo" }).click()
  const bar = page.getByRole("region", { name: "Downloads" })
  await expect(bar).toBeInViewport({ ratio: 1 })
  const row = page.getByRole("row", { name: /Peas.*Delivery/ })
  const open = row.getByRole("button")
  await open.press("Enter")
  await expect(open).toBeFocused()
  await expect(row).toBeInViewport({ ratio: 1 })
  await expect(bar).toBeInViewport({ ratio: 1 })
  const focused = (await open.boundingBox())!
  expect(focused.y + focused.height).toBeLessThan((await bar.boundingBox())!.y)
})
