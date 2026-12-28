import { useEffect, useRef, useState } from "react"
import { demo } from "./demo-data"
import { parse } from "./csv"
import type { Inputs, Issue, Slot, Source, Table } from "./types"

const slots = ["recipes", "website", "delivery"] as const
const samples = demo()
function template(slot: Slot) {
  const header = "dish_id,dish_name,contains,may_contain"
  const text = slot === "recipes"
    ? "dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis\nB07,Butter Beans,I1,Butter,DEMO-1,milk,NONE,YES,NONE,NONE,NONE"
    : header + "\nB07,Butter Beans," + (slot === "website" ? "milk" : "NONE") + ",NONE"
  return "data:text/csv;charset=utf-8," + encodeURIComponent(text)
}

export function problems(issues: readonly Issue[]) {
  const emptyCells = issues.filter(issue => issue.code === "missing" && issue.field)
  const visible = issues.filter(issue => issue.code === "missing" || !emptyCells.some(empty =>
    empty.file === issue.file && empty.line === issue.line && empty.field === issue.field
  ))
  return [...new Set(visible.map(problem))]
}

function problem(issue: Issue) {
  const location = issue.file + (issue.line ? " line " + issue.line : "")
  if (issue.field === "complete" && issue.line && issue.line > 1) {
    return location + ": Set complete to YES only after you have checked the ingredient. Then load the file again."
  }
  if (issue.code === "missing" && issue.field && issue.line && issue.line > 1) {
    const hint = ["contains", "may_contain"].includes(issue.field) ? ", using NONE only if it was checked" : ""
    return location + ": " + issue.field + " is empty. Fill it in" + hint + ", then load the file again."
  }
  const field = issue.field ? issue.field + ": " : ""
  return location + ": " + field + issue.message.replace(/\.$/, "") + ". " + issue.recovery
}

export type Selection = Partial<Record<Slot, File>>

export async function readFiles(selected?: Selection): Promise<Inputs> {
  const results = await Promise.all(slots.map(async (slot, index) => {
    const file = selected?.[slot]
    if (!selected) return parse(samples[index])
    try {
      if (file) {
        const source: Source = { slot, file: file.name, bytes: file.size > 2097152 ? new Uint8Array(2097153) : new Uint8Array(await file.arrayBuffer()) }
        return parse(source)
      }
    } catch {}
    return { ok: false as const, issues: [{ code: "missing" as const, file: file?.name ?? slot + ".csv",
      message: "File unavailable", recovery: "Select the file again." }] as const }
  }))
  const [recipes, website, delivery] = results
  return { recipes, website, delivery }
}

const labels = { recipes: "Recipes", website: "Website menu", delivery: "Delivery menu" }

export function unmatchedRows(table: Table) {
  const id = table.header.cells.indexOf("dish_id")
  return table.rows.filter(row => !row.cells[id].trim())
}

export function Files({ inputs, pending, approvals, onRead }: {
  inputs?: Inputs
  pending: boolean
  approvals: number
  onRead: (files: Selection | undefined, replacing: boolean) => void
}) {
  const [files, setFiles] = useState<Selection>({})
  const [pickerVersion, setPickerVersion] = useState(0)
  const [editing, setEditing] = useState(false)
  const [replacement, setReplacement] = useState<{ files?: Selection, trigger: HTMLButtonElement }>()
  const warning = useRef<HTMLParagraphElement>(null)
  const first = useRef<HTMLInputElement>(null)
  const replace = useRef<HTMLButtonElement>(null)
  const picking = !inputs || editing

  useEffect(() => {
    if (replacement) warning.current?.focus()
  }, [replacement])
  useEffect(() => {
    if (editing) first.current?.focus()
  }, [editing])

  function start(selected?: Selection, replacing = false) {
    setReplacement(undefined)
    setEditing(false)
    if (!selected) {
      setFiles({})
      setPickerVersion(version => version + 1)
    }
    onRead(selected, replacing)
  }

  function request(trigger: HTMLButtonElement, selected?: Selection) {
    if (approvals) setReplacement({ files: selected, trigger })
    else start(selected)
  }

  return <>
    <div className={picking ? "intro" : "strip"}>
      {!inputs && <h1>Compare your website and delivery menus with your recipe records.</h1>}
      {!picking && slots.map(slot => {
        const result = inputs![slot]
        const issues = result.ok ? [...result.value.warnings, ...result.value.issues] : result.issues
        return <div key={slot} className="file">
          <b>{labels[slot]}</b>
          <span>{result.ok ? result.value.header.file : result.issues[0].file}</span>
          {problems(issues).map(text => <p key={text}>{text}</p>)}
          {result.ok && unmatchedRows(result.value).map(row => <details key={row.line}>
            <summary>{row.file} line {row.line} is not matched to any dish.</summary>
            <dl>{result.value.header.cells.map((field, index) => <div key={field}>
              <dt>{field}</dt><dd>{row.cells[index] || "Empty"}</dd>
            </div>)}</dl>
          </details>)}
        </div>
      })}
      <div className="actions">
        <button className={inputs || replacement ? "" : "primary"} disabled={pending}
          onClick={event => request(event.currentTarget)}>Load demo</button>
        {!picking && <button ref={replace} disabled={pending} onClick={() => setEditing(true)}>Replace files</button>}
      </div>
    </div>
    <section key={pickerVersion} hidden={!picking} className="pickers" aria-label="Import CSV files">
      <div className="files">{slots.map(slot => <div key={slot}>
        <label htmlFor={slot}>{labels[slot]}</label>
        <input ref={slot === "recipes" ? first : undefined} id={slot} type="file" accept=".csv" disabled={pending}
          onChange={event => setFiles({ ...files, [slot]: event.target.files?.[0] })}/>
        <a download={slot + ".csv"} href={template(slot)} aria-label={"Download template for " + labels[slot]}>Download template</a>
      </div>)}</div>
      <div className="import-actions">
        <p>Replace the fictional example row in each template before importing.</p>
        <div className="actions">
          {inputs && <button onClick={() => {
            setEditing(false)
            requestAnimationFrame(() => replace.current?.focus())
          }}>Cancel</button>}
          <button disabled={pending || !slots.some(slot => files[slot])}
            onClick={event => request(event.currentTarget, files)}>Compare files</button>
        </div>
      </div>
    </section>
    {replacement && <section className="reload-warning" aria-label="Replace files">
      <p ref={warning} tabIndex={-1} role="alert">Loading new files clears {approvals} {approvals === 1 ? "approval" : "approvals"}. Download your copies first.</p>
      <div className="actions">
        <button onClick={() => start(replacement.files, true)}>Load anyway</button>
        <button className="primary" onClick={() => {
          setReplacement(undefined)
          replacement.trigger.focus()
        }}>Keep working</button>
      </div>
    </section>}
  </>
}
