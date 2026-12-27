import { Fragment, useEffect, useRef, useState } from "react"
import { demo } from "./demo-data"
import { parse } from "./csv"
import { UK } from "./rules"
import { beginRead, finishRead } from "./session"
import { Approval } from "./approval-ui"
import { active } from "./approval"
import { Downloads } from "./download"
import type { Session } from "./types"
import type { Finding, Issue, Inputs, ReadState, Row, Slot, Source } from "./types"
import "./style.css"

const slots = ["recipes", "website", "delivery"] as const
const samples = demo()
function template(slot: Slot) {
  const header = "dish_id,dish_name,contains,may_contain"
  const text = slot === "recipes"
    ? "dish_id,dish_name,ingredient_id,ingredient_name,source_ref,contains,may_contain,complete,so2_value,so2_unit,so2_basis\nB07,Butter Beans,I1,Butter,DEMO-1,milk,NONE,YES,NONE,NONE,NONE"
    : header + "\nB07,Butter Beans," + (slot === "website" ? "milk" : "NONE") + ",NONE"
  return "data:text/csv;charset=utf-8," + encodeURIComponent(text)
}

function message(f: Exclude<Finding, { kind: "Needs review" }>) {
  const menu = "Your " + f.channel + " menu"
  const name = f.token.replaceAll("_", " ")
  if (f.kind === "Match") return menu + " and recipe records agree about " + name + "."
  const checks = " Check with your supplier and kitchen before changing the warning."
  switch (f.label) {
    case "Omission": return menu + " leaves out " + name + " listed in the recipe. Review adding it."
    case "Missing precaution": return menu + " leaves out the recipe’s “may contain " + name + "” warning. Review adding it."
    case "Understated presence": return menu + " says “may contain " + name + "” but the recipe lists it. Review changing it to “contains " + name + "”."
    case "Overstated presence": return menu + " says “contains " + name + "” but the recipe says “may contain " + name + "”." + checks
    case "Possible over-declaration": return menu + " lists " + name + " but the recipe records do not." + checks
    case "Unsupported precaution": return menu + " says “may contain " + name + "” but the recipe records do not." + checks
  }
}

function problems(issues: readonly Issue[]) {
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

function Sources({ rows, title, inputs, finding }: {
  rows: readonly Row[], title: string, inputs: Inputs, finding: Finding
}) {
  return <section><strong>{title}</strong>
    {rows.length ? rows.map(row => {
      const input = inputs[row.slot]
      if (!input.ok) return null
      const fields = input.value.header.cells
      const first = ["ingredient_name", "contains", "may_contain", "source_ref"]
      const measured = fields.some((field, index) => field.startsWith("so2_") && row.cells[index].trim() !== "NONE")
      const extra = fields.filter(field => !first.includes(field) && (
        (field.startsWith("so2_") && (measured || finding.token === "sulphites")) ||
        (finding.kind === "Needs review" && finding.issues.some(i =>
          i.file === row.file && i.line === row.line && i.field === field))))
      function cell(field: string) {
        const value = row.cells[fields.indexOf(field)]
        const relevant = finding.kind === "Needs review"
          ? finding.issues.some(i => i.file === row.file && i.line === row.line && i.field === field) ||
            (row.slot === "recipes" && field === "contains" && value.trim() !== "NONE" && !!value.trim())
          : (field === "contains" || field === "may_contain") &&
            (value.trim().split("|").includes(finding.token) ||
              (row.slot !== "recipes" && finding.observed === "Not declared") ||
              (row.slot === "recipes" && finding.expected === "Not declared")) ||
            (finding.token === "sulphites" && field.startsWith("so2_"))
        return <div key={field}><dt>{field}</dt><dd>{relevant
          ? <strong className="proof">{value || "Empty"}</strong> : value || "Empty"}</dd></div>
      }
      return <div key={row.line}><h3>{row.file}, Line {row.line}</h3>
        {row.slot === "recipes" ? <>
          <dl>{[...first, ...extra].map(cell)}</dl>
          <details><summary>Show full row</summary><dl>{fields.map(cell)}</dl></details>
        </> : <dl>{fields.map(cell)}</dl>}
      </div>
    }) : <p>No matching row</p>}
  </section>
}

function priority(f: Finding) {
  if (f.kind === "Needs review") return 3
  if (f.kind !== "Change") return 4
  const rank = ["Omission", "Understated presence", "Missing precaution"].indexOf(f.label)
  return rank < 0 ? 4 : rank
}

function nameOf(row: Row | undefined, inputs: Inputs) {
  if (!row) return ""
  const source = inputs[row.slot]
  return source.ok ? row.cells[source.value.header.cells.indexOf("dish_name")] : ""
}

function Review({ findings, session, onChange }: {
  findings: readonly Finding[], session: Session, onChange: (next: Session) => void
}) {
  const { inputs } = session
  const approved = active(session)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const groups = new Map<string, Finding[]>()
  for (const f of findings) {
    const key = f.kind === "Needs review" ? JSON.stringify([f.dishId, f.issues.map(i => [i.file,i.line,i.field,i.code])]) : f.key
    const group = groups.get(key) ?? []
    group.push(f)
    groups.set(key, group)
  }
  return <table><caption>Menu comparison</caption><thead><tr>
    {["Dish","Menu","Allergen","Menu claim","Recipe","Status"].map(h => <th key={h} scope="col">{h}</th>)}
  </tr></thead><tbody>{[...groups.values()].sort((a, b) => priority(a[0]) - priority(b[0])).map(group => {
    const f = group[0]
    const status = approved.has(f.key) ? "✓ Approved" : f.kind === "Needs review" ? "⚠ Needs review" : f.kind === "Match" ? "= Match" :
      f.requiresChecks ? "☷ Checks needed" : "✎ Change"
    const channels = [...new Set(group.map(x => x.channel))]
    const tokens = [...new Set(group.map(x => x.token))]
    const expanded = open.has(f.key)
    const known = [...new Set(group.filter(item => item.kind === "Needs review" && item.knownPresence.length).map(item => item.token))]
    return <Fragment key={f.key}><tr>
      <td data-label="Dish"><b>{f.dishId}</b> {nameOf(f.recipe[0] ?? f.menu[0], inputs)}</td>
      <td data-label="Menu">{channels.join(", ")}</td>
      <td data-label="Allergen">{tokens.length > 1 ? tokens.length + " allergens" : f.token.replaceAll("_"," ")}</td>
      <td data-label="Menu claim">{group.length > 1 ? "See evidence" : f.observed}</td>
      <td data-label="Recipe">{f.expected}</td>
      <td data-label="Status"><button aria-expanded={expanded} onClick={() => {
        const next = new Set(open)
        if (expanded) next.delete(f.key)
        else next.add(f.key)
        setOpen(next)
      }}>{status}</button></td>
    </tr>
    {expanded && <tr className="evidence"><td colSpan={6}>
      {f.kind === "Needs review" ? <>
        {problems(f.issues).map(text => <p key={text}>{text}</p>)}
        {known.length > 0 && <p>Known allergens: {known.join(", ")}</p>}
        <details><summary>All affected allergens ({tokens.length})</summary>{tokens.join(", ")}</details>
      </> : <p>{message(f)}</p>}
      <div className="sources">
        {channels.map(channel => <Sources key={channel} title={channel} inputs={inputs} finding={f}
          rows={group.find(x => x.channel === channel)!.menu}/>)}
        <Sources title="Recipe evidence" rows={f.recipe} inputs={inputs} finding={f}/>
      </div>
      {f.kind === "Change" && <Approval finding={f} session={session} onChange={onChange}/>}
    </td></tr>}
    </Fragment>
  })}</tbody></table>
}

export function App() {
  const [state, setState] = useState<ReadState>({ generation: 0, pending: false, current: undefined })
  const latest = useRef(state)
  const [files, setFiles] = useState<Partial<Record<Slot, File>>>({})
  const [replacement, setReplacement] = useState<{ files?: typeof files, trigger: HTMLButtonElement }>()
  const warning = useRef<HTMLParagraphElement>(null)
  const summaryHeading = useRef<HTMLHeadingElement>(null)
  const focusAfterRead = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (replacement) warning.current?.focus()
  }, [replacement])
  useEffect(() => {
    if (!state.pending && state.generation === focusAfterRead.current) {
      summaryHeading.current?.focus()
      focusAfterRead.current = undefined
    }
  }, [state.generation, state.pending])

  function requestRead(trigger: HTMLButtonElement, selected?: typeof files) {
    if (latest.current.current && active(latest.current.current).size) {
      setReplacement({ files: selected, trigger })
    } else {
      void read(selected)
    }
  }
  function updateSession(next: Session) {
    if (latest.current.pending || latest.current.current?.revision !== next.revision) return
    latest.current = { ...latest.current, current: next }
    setState(latest.current)
  }
  async function read(selected?: typeof files, replacing = false) {
    const pending = beginRead(latest.current)
    focusAfterRead.current = replacing ? pending.generation : undefined
    latest.current = pending
    setState(pending)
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
    const inputs: Inputs = { recipes, website, delivery }
    latest.current = finishRead(latest.current, pending.generation, inputs, UK, new Date().toISOString())
    setState(latest.current)
  }
  const session = state.current
  const approvals = session ? active(session) : new Map()
  const findings = session?.findings ?? []
  const matches = findings.filter(f => f.kind === "Match")
  const changes = findings.filter(f => f.kind !== "Match")
  const failed = slots.filter(slot => session && !session.inputs[slot].ok)
  function summary(channel: "website" | "delivery") {
    const items = changes.filter(f => f.channel === channel)
    const differences = items.filter(f => f.kind === "Change").length
    const approved = items.filter(f => approvals.has(f.key)).length
    const reviews = new Set(items.filter(f => f.kind === "Needs review").map(f => f.dishId)).size
    const parts: string[] = []
    if (differences) {
      const count = differences === 1 ? "one difference" : differences + " differences"
      parts.push(count + (approved ? ", " + approved + " approved" : ""))
    }
    if (reviews) parts.push(reviews === 1 ? "one dish to review" : reviews + " dishes to review")
    return "Your " + channel + " menu " + (parts.length ? "has " + parts.join(" and ") : "matches the recipe records")
  }
  const descriptions = (["website", "delivery"] as const).filter(slot => !failed.includes(slot) && !failed.includes("recipes"))
    .map(slot => summary(slot))
  const heading = failed.length ? "Could not load " + failed.map(slot => {
    const result = session!.inputs[slot]
    return result.ok ? result.value.header.file : result.issues[0].file
  }).join(" and ") +
    (descriptions.length ? ". " + descriptions.join(". ") : "") : descriptions.join(". ")
  return <main aria-busy={state.pending}>
    <header><h1>MenuSafe</h1><span>UK · 14 allergen groups</span></header>
    <p>Compare your website and delivery menus with your recipe records.</p>
    <button disabled={state.pending} onClick={event => requestRead(event.currentTarget)}>Load demo</button>
    <p>Your files stay on this device.</p>
    <div className="files">{slots.map(slot => <section key={slot}>
      <label>{{ recipes: "Recipes", website: "Website menu", delivery: "Delivery menu" }[slot]}<input type="file" accept=".csv" disabled={state.pending}
        onChange={e => setFiles({ ...files, [slot]: e.target.files?.[0] })}/></label>
      <a download={slot + ".csv"} href={template(slot)}>Download template</a>
    </section>)}</div>
    <p>Replace the fictional example row in each template before importing.</p>
    <button disabled={state.pending || !slots.some(slot => files[slot])}
      onClick={event => requestRead(event.currentTarget, files)}>Compare files</button>
    {replacement && <section className="reload-warning" aria-label="Replace files">
      <p ref={warning} tabIndex={-1} role="alert">Loading new files clears {approvals.size} {approvals.size === 1 ? "approval" : "approvals"}. Download your copies first.</p>
      <button onClick={() => {
        setReplacement(undefined)
        void read(replacement.files, true)
      }}>Load anyway</button>
      <button onClick={() => {
        setReplacement(undefined)
        replacement.trigger.focus()
      }}>Keep working</button>
    </section>}
    <div role="status">{state.pending ? "Reading files…" : session &&
      <h2 ref={summaryHeading} tabIndex={-1}>{heading}.</h2>}</div>
    {session && !state.pending && <>
      {slots.map(slot => {
        const result = session.inputs[slot]
        const issues = result.ok ? [...result.value.warnings, ...result.value.issues] : result.issues
        return <section key={slot}><b>{slot}</b> · {result.ok ? result.value.header.file : result.issues[0].file}
          {problems(issues).map(text => <p key={text}>{text}</p>)}
        </section>
      })}
      {changes.length > 0 && <Review session={session} onChange={updateSession} findings={changes}/>}
      {matches.length > 0 && <details><summary>{matches.length} matches</summary>
        <Review session={session} onChange={updateSession} findings={matches}/>
      </details>}
      <Downloads session={session}/>
    </>}
  </main>
}
