import { expect, test } from "@playwright/test"
import type { Page } from "@playwright/test"
import Papa from "papaparse"

const menuHeader = "dish_id,dish_name,contains,may_contain"
const recipeHeader = "dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis"

async function upload(page: Page, label: string, name: string, text: string) {
  await page.getByLabel(label, { exact: true }).setInputFiles({
    name, mimeType: "text/csv", buffer: Buffer.from(text)
  })
}

async function download(page: Page, name: string) {
  const pending = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download " + name }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe(name)
  const chunks: Buffer[] = []
  for await (const chunk of await file.createReadStream()) chunks.push(Buffer.from(chunk))
  const bytes = Buffer.concat(chunks)
  expect([...bytes.subarray(0, 4)]).toEqual([239, 187, 191, 34])
  const parsed = Papa.parse<string[]>(bytes.toString("utf8"), { skipEmptyLines: true })
  expect(parsed.errors).toEqual([])
  return parsed.data
}

for (const width of [1280, 320]) {
  test.describe("Menu review at " + width, () => {
    test.use({ viewport: { width, height: 800 } })

    for (const action of ["next", "last", "revoke", "stay"]) {
      test("41 focus after closing: " + action, async ({ page }) => {
        await page.goto("./")
        await page.getByRole("button", { name: "Load demo" }).click()
        const status = page.getByRole("combobox", { name: "Status" })
        if (action === "last") await page.getByRole("combobox", { name: "Menu" }).selectOption("delivery")
        if (action !== "stay") await status.selectOption("Change")
        const buttons = page.getByRole("table").getByRole("button")
        const first = buttons.first()
        await first.click()
        if (action !== "stay") {
          await page.getByLabel("Name (made up for the demo)").fill("Sam")
          await page.getByLabel(/Reason for/).fill("Checked")
          await page.getByRole("button", { name: "Approve correction" }).click()
          await expect(page.getByRole("form").getByRole("status")).toBeFocused()
        }
        if (action === "revoke") {
          await status.selectOption("Approved")
          await first.click()
          await page.getByRole("button", { name: "Revoke this correction" }).click()
          await page.getByLabel(/Reason for/).fill("Check again")
          await page.getByRole("button", { name: "Revoke approval" }).click()
          await expect(page.getByText("Approval revoked.")).toBeFocused()
        }
        await first.press("Enter")
        if (action === "last" || action === "revoke") {
          await expect(buttons).toHaveCount(0)
          await expect(status).toBeFocused()
        } else {
          await expect(first).toHaveAttribute("aria-expanded", "false")
          await expect(first).toBeFocused()
        }
      })
    }

    for (const allMissing of [false, true]) {
      test("42 unmatched rows, all missing: " + allMissing, async ({ page }) => {
        await page.goto("./")
        for (const label of ["Recipes", "Website menu", "Delivery menu"]) {
          const recipe = label === "Recipes"
          const file = label.split(" ")[0] + ".csv"
          const cells = recipe ? "Beans,I1,Butter,REF,milk,NONE,YES,NONE,NONE,NONE" : "Beans,NONE,NONE"
          const valid = allMissing ? "" : "\nA," + cells
          await upload(page, label, file, (recipe ? recipeHeader : menuHeader) + valid + "\n," + cells)
        }
        await page.getByRole("button", { name: "Compare files" }).click()
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
        await expect(page.getByRole("form")).toHaveCount(0)
        await expect(page.getByRole("button", { name: /matches/ })).toHaveCount(allMissing ? 0 : 1)
        if (!allMissing) await expect(page.getByRole("button", { name: "0 matches" })).toBeVisible()
        for (const file of ["Recipes.csv", "Website.csv", "Delivery.csv"]) {
          const line = file + " line " + (allMissing ? 2 : 3)
          await expect(page.getByText(line + ": dish_id is empty", { exact: false })).toBeVisible()
          const proof = page.getByText(line + " is not matched to any dish.")
          await expect(proof).toBeVisible()
          await proof.click()
          await expect(page.getByRole("definition").filter({ hasText: "Beans" })).toHaveCount(
            ["Recipes.csv", "Website.csv", "Delivery.csv"].indexOf(file) + 1)
        }
        await expect(page.getByRole("definition").filter({ hasText: "REF" })).toBeVisible()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      })
    }

    test("43 grouped claims from missing information files", async ({ page }) => {
      await page.goto("./")
      for (const label of ["Recipes", "Website menu", "Delivery menu"]) {
        const file = label.split(" ")[0].toLowerCase() + ".csv"
        await page.getByLabel(label, { exact: true }).setInputFiles("mock-up-data/3-missing-information/" + file)
      }
      await page.getByRole("button", { name: "Compare files" }).click()
      for (const [dish, menu, recipe] of [
        ["Cheese chips", "Unknown", "Contains milk"],
        ["Egg sandwich", "Unknown", "Contains wheat, eggs"],
        ["Fish fingers", "Contains fish", "Unknown. Known allergens: fish"]
      ]) {
        const row = page.getByRole("row").filter({ hasText: dish }).filter({ hasText: "All groups" })
        await expect(row.getByRole("cell").nth(3)).toHaveText(menu)
        await expect(row.getByRole("cell").nth(4)).toHaveText(recipe)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    })

    test("checks the demo, evidence, decisions, downloads and both reload choices", async ({ page }) => {
      const requests: string[] = []
      const errors: string[] = []
      page.on("request", request => requests.push(request.method() + " " + request.url()))
      page.on("pageerror", error => errors.push(error.message))
      await page.goto("./")
      await expect(page.getByRole("heading", { name: "MenuSafe" })).toBeVisible()
      await expect(page.getByText("Compare your website and delivery menus with your recipe records.")).toBeVisible()
      const load = page.getByRole("button", { name: "Load demo" })
      await expect(load).toHaveCSS("background-color", "rgb(23, 76, 130)")
      expect((await load.boundingBox())!.y).toBeLessThan((await page.getByLabel("Recipes", { exact: true }).boundingBox())!.y)
      const initialRequests = requests.length
      await load.click()
      const summary = page.getByRole("heading").filter({ hasText: "Your website menu" })
      await expect(summary).toContainText("one dish to review")
      expect((await summary.boundingBox())!.y).toBeLessThan((await page.getByRole("table").first().boundingBox())!.y)
      const row = page.getByRole("row").filter({ hasText: "B07" }).filter({ hasText: "delivery" }).first()
      await row.getByRole("button").click()
      const form = page.getByRole("form", { name: "B07 delivery milk" })
      await expect(form).toContainText("Add milk to contains on line 5 of delivery.csv. Your original file is not changed.")
      for (const source of ["delivery.csv, Line 5", "recipes.csv, Line 8", "recipes.csv, Line 9"]) {
        await expect(page.getByRole("heading", { name: source, exact: true })).toBeVisible()
      }
      await page.getByText("Show full row", { exact: true }).first().click()
      await expect(page.getByRole("term").filter({ hasText: "ingredient_id" })).toHaveCount(1)
      const name = form.getByLabel("Name (made up for the demo)")
      const act = async (action: string) => {
        await name.fill("Sam")
        await form.getByLabel(/Reason for/).fill("Butter added")
        await form.getByRole("button", { name: action }).click()
      }
      await act("Approve correction")
      await expect(form.getByText("Approved by Sam: Butter added")).toBeVisible()
      await expect(summary).toContainText("1 approved")
      const website = await download(page, "website.csv")
      const delivery = await download(page, "delivery.csv")
      const history = await download(page, "history.csv")
      expect(website[2]).toEqual(["B07", "Butter Beans", "milk", "NONE"])
      expect(delivery[4]).toEqual(["B07", "Butter Beans", "milk", "NONE"])
      expect(history[1].slice(8, 16)).toEqual(["delivery", "B07", "milk", "milk", "delivery.csv", "5", "Not declared", "Contains"])
      await form.getByRole("button", { name: "Revoke this correction" }).click()
      await act("Revoke approval")
      expect((await download(page, "delivery.csv"))[4][2]).toBe("NONE")
      expect((await download(page, "history.csv"))[2][0]).toBe("revoke")
      await act("Approve correction")
      const warning = page.getByText("Loading new files clears 1 approval. Download your copies first.")
      await load.click()
      await expect(warning).toBeFocused()
      const keep = page.getByRole("button", { name: "Keep working" })
      const replace = page.getByRole("button", { name: "Load anyway" })
      await expect(keep).toHaveCSS("background-color", "rgb(23, 76, 130)")
      await expect(keep).toHaveCSS("color", "rgb(255, 255, 255)")
      await expect(replace).toHaveCSS("background-color", "rgb(255, 255, 255)")
      await expect(replace).toHaveCSS("border-top-color", "rgb(23, 76, 130)")
      await keep.click()
      await expect(form.getByText("Approved by Sam: Butter added")).toBeVisible()
      await load.click()
      await expect(warning).toBeVisible()
      await replace.click()
      await expect(summary).toBeFocused()
      await expect(summary).not.toContainText("approved")
      await row.getByRole("button").click()
      await expect(name).toHaveValue("Sam")
      expect((await download(page, "delivery.csv"))[4][2]).toBe("NONE")
      expect((await download(page, "history.csv")).at(-1)?.[0]).toBe("reset")
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      expect(errors).toEqual([])
      expect(requests.slice(initialRequests)).toEqual([])
      expect(requests.every(item => item.startsWith("GET http://127.0.0.1:4173/menusafe/"))).toBe(true)
    })

    test("reads local files and isolates malformed and missing menus", async ({ page }) => {
      await page.goto("./")
      const requests: string[] = []
      page.on("request", request => requests.push(request.url()))
      const recipe = recipeHeader + '\nA,"Café, beans",I1,Butter,DEMO,milk,NONE,YES,NONE,NONE,NONE'
      const menu = menuHeader + '\nA,"Café, beans",milk,NONE'
      await upload(page, "Recipes", "r.csv", recipe)
      await upload(page, "Website menu", "w.csv", menu)
      await upload(page, "Delivery menu", "d.csv", menu.replace("milk", "NONE"))
      const compare = page.getByRole("button", { name: "Compare files" })
      await compare.click()
      await expect(page.getByRole("heading", { name: /one difference/ })).toContainText("Your website menu matches the recipe records.")
      const approve = async () => {
        await page.getByRole("button", { name: /Change/ }).click()
        const form = page.getByRole("form", { name: "A delivery milk" })
        await form.getByLabel("Name (made up for the demo)").fill("Sam")
        await form.getByLabel(/Reason for/).fill("Butter added")
        await form.getByRole("button", { name: "Approve correction" }).click()
        await expect(form.getByRole("status")).toHaveText("Approved by Sam: Butter added")
      }
      await approve()
      await page.getByRole("button", { name: "Replace files" }).click()
      await expect(page.getByLabel("Recipes", { exact: true })).toBeFocused()
      await upload(page, "Delivery menu", "d.csv", menu)
      await compare.click()
      await page.getByRole("button", { name: "Load anyway" }).click()
      await expect(page.getByRole("heading", { name: /Your website menu matches/ })).toBeFocused()
      await expect(page.getByRole("heading", { name: /Your website menu matches/ })).toContainText("Your delivery menu matches the recipe records.")
      await page.getByRole("button", { name: "Replace files" }).click()
      await upload(page, "Delivery menu", "d.csv", menu.replace("milk", "NONE"))
      await compare.click()
      await approve()
      await page.getByRole("button", { name: "Replace files" }).click()
      await expect(page.getByLabel("Recipes", { exact: true })).toBeFocused()
      await upload(page, "Delivery menu", "d.csv", menu)
      await upload(page, "Website menu", "broken.csv", menuHeader + '\nA,"broken,NONE,NONE')
      await compare.click()
      await page.getByRole("button", { name: "Load anyway" }).click()
      await expect(page.getByRole("heading", { name: /Could not load broken.csv/ })).toBeFocused()
      await expect(page.getByRole("heading", { name: /Could not load/ })).toContainText("Could not load broken.csv. Your delivery menu matches")
      await expect(page.getByText("Could not be compared", { exact: true }).first()).toBeVisible()
      await expect(page.getByRole("button", { name: "Download website.csv" })).toBeDisabled()
      await expect(page.getByRole("button", { name: "Download delivery.csv" })).toBeEnabled()
      await page.getByRole("button", { name: "Replace files" }).click()
      await upload(page, "Website menu", "w.csv", menu)
      await page.getByLabel("Delivery menu", { exact: true }).setInputFiles([])
      await compare.click()
      await expect(page.getByRole("heading", { name: /Could not load/ })).toContainText("Could not load delivery.csv.")
      expect(requests).toEqual([])
    })
  })
}

test("shows all six changes, agreement, review and checks for both menus", async ({ page }) => {
  await page.goto("./")
  const rows = [
    ["A", "milk,NONE", "NONE,NONE"], ["B", "NONE,milk", "NONE,NONE"],
    ["C", "milk,NONE", "NONE,milk"], ["D", "NONE,milk", "milk,NONE"],
    ["E", "NONE,NONE", "milk,NONE"], ["F", "NONE,NONE", "NONE,milk"],
    ["G", "milk,NONE", "milk,NONE"], ["H", "milk,", "milk,NONE"]
  ]
  const recipes = rows.map(([id, claim]) => id + ",Beans,I1,Butter,DEMO," + claim + ",YES,NONE,NONE,NONE")
  const menus = rows.map(([id, , claim]) => id + ",Beans," + claim)
  await upload(page, "Recipes", "recipes.csv", [recipeHeader, ...recipes].join("\n"))
  for (const label of ["Website menu", "Delivery menu"]) {
    await upload(page, label, label.split(" ")[0] + ".csv", [menuHeader, ...menus].join("\n"))
  }
  await page.getByRole("button", { name: "Compare files" }).click()
  const messages = [
    "leaves out milk listed in the recipe. Review adding it.",
    "leaves out the recipe’s “may contain milk” warning. Review adding it.",
    "says “may contain milk” but the recipe lists it. Review changing it to “contains milk”.",
    "says “contains milk” but the recipe says “may contain milk”.",
    "lists milk but the recipe records do not.",
    "says “may contain milk” but the recipe records do not."
  ]
  for (const channel of ["website", "delivery"]) {
    for (const [index, message] of messages.entries()) {
      const id = rows[index][0]
      const row = page.getByRole("row", { name: new RegExp("^Beans\\s*" + id + " ") }).filter({ hasText: channel })
      await row.getByRole("button", { name: index < 3 ? /Change/ : /Checks needed/ }).click()
      const expected = "Your " + channel + " menu " + message +
        (index < 3 ? "" : " Check with your supplier and kitchen before changing the warning.")
      await expect(page.getByText(expected, { exact: true })).toBeVisible()
      if (index >= 3) {
        const form = page.getByRole("form", { name: id + " " + channel + " milk" })
        await expect(form.getByText("Confirm both checks before weakening this warning")).toBeVisible()
        await expect(form.getByRole("checkbox")).toHaveCount(2)
      }
    }
    await expect(page.getByRole("heading", { name: /one dish to review/ })).toContainText("Your " + channel + " menu")
  }
  const review = page.getByRole("row", { name: /Beans\s*H / })
  await review.getByRole("button", { name: /Needs review/ }).click()
  await expect(page.getByText(/recipes.csv line 9: may_contain is empty/)).toHaveCount(2)
  await expect(page.getByText("Known allergens: milk", { exact: true })).toBeVisible()
  await page.getByText(/^\d+ matches$/).click()
  for (const channel of ["website", "delivery"]) {
    const row = page.getByRole("row", { name: /^Beans\s*G / }).filter({ hasText: channel }).filter({ hasText: "milk" })
    await row.getByRole("button", { name: /Match/ }).click()
    await expect(page.getByText("Your " + channel + " menu and recipe records agree about milk.", { exact: true })).toBeVisible()
  }
})


test("filters rows without changing totals and opens only one row", async ({ page }) => {
  await page.goto("./")
  await page.getByRole("button", { name: "Load demo" }).click()
  const menu = page.getByRole("combobox", { name: "Menu" })
  const status = page.getByRole("combobox", { name: "Status" })
  const table = page.getByRole("table")
  await expect(menu).toContainText("Delivery (157)")
  await expect(status).toContainText("Issues (7)")
  await expect(status).toContainText("Match (306)")
  await expect(table.getByRole("button", { name: /Match/ })).toHaveCount(0)
  const first = table.getByRole("button", { name: /Change/ }).first()
  await first.click()
  await table.getByRole("button", { name: /Checks needed/ }).first().click()
  await expect(first).toHaveAttribute("aria-expanded", "false")
  await expect(table.getByRole("form")).toHaveCount(1)
  await menu.selectOption("delivery")
  await status.selectOption("Change")
  await expect(table.getByRole("button", { name: /Change/ })).toHaveCount(1)
  await expect(table.getByText("Website")).toHaveCount(0)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("one dish to review")
  await table.getByRole("button", { name: /Change/ }).click()
  await page.getByLabel("Name (made up for the demo)").fill("Sam")
  await page.getByLabel(/Reason for/).fill("Butter added")
  await page.getByRole("button", { name: "Approve correction" }).click()
  const decision = table.getByRole("status")
  await expect(decision).toHaveText("Approved by Sam: Butter added")
  await expect(decision).toBeFocused()
  await expect(page.getByText("1 row", { exact: true })).toBeVisible()
  await table.getByRole("button", { name: /Approved Close/ }).click()
  await expect(page.getByText(/No rows for these filters/)).toBeVisible()
  await status.selectOption("Approved")
  await expect(table.getByRole("button", { name: /Approved/ })).toHaveCount(1)
  await table.getByRole("button", { name: /Approved/ }).click()
  await page.getByRole("button", { name: "Revoke this correction" }).click()
  await page.getByLabel(/Reason for/).fill("Check again")
  await page.getByRole("button", { name: "Revoke approval" }).click()
  await expect(decision).toHaveText("Approval revoked.")
  await expect(decision).toBeFocused()
  await expect(page.getByText("1 row", { exact: true })).toBeVisible()
  await menu.selectOption("website")
  await expect(page.getByText(/No rows for these filters/)).toBeVisible()
  await menu.selectOption("delivery")
  await status.selectOption("Match")
  await expect(table.getByRole("button", { name: /Match/ })).toHaveCount(153)
})
