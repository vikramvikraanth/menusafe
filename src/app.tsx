import { useRef, useState } from "react"
import { demo } from "./demo-data"
import { parse } from "./csv"
import { UK } from "./rules"
import { beginRead, finishRead } from "./session"
import type { Finding, Inputs, ReadState, Row, Slot, Source } from "./types"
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

function message(f: Finding) {
  const menu = "Your " + f.channel + " menu"
  const name = f.token.replaceAll("_", " ")
  if (f.kind === "Match") return menu + " and recipe records agree about " + name + "."
  if (f.kind === "Needs review") return "To check " + name + " on your " + f.channel +
    " menu, correct " + f.issues[0].file + " and load it again."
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

function Sources({ rows, title }: { rows: readonly Row[], title: string }) {
  return <section><strong>{title}</strong>
    {rows.length ? rows.map(row => <p key={row.line}>{row.file} · Line {row.line}<br/>
      <code>{row.cells.join(" | ")}</code></p>) : <p>No matching row</p>}
  </section>
}

function Review({ findings }: { findings: readonly Finding[] }) {
  const groups = new Map<string, Finding[]>()
  for (const f of findings) {
    const key = f.kind === "Needs review" ? JSON.stringify([f.dishId, f.issues.map(i => [i.file,i.line,i.field,i.code])]) : f.key
    const group = groups.get(key) ?? []
    group.push(f)
    groups.set(key, group)
  }
  return <table><caption>Menu comparison</caption><thead><tr>
    {["Dish","Menu","Allergen","Menu claim","Recipe","Status"].map(h => <th key={h} scope="col">{h}</th>)}
  </tr></thead><tbody>{[...groups.values()].map(group => {
    const f = group[0]
    const status = f.kind === "Needs review" ? "⚠ Needs review" : f.kind === "Match" ? "= Match" :
      f.requiresChecks ? "☷ Checks needed" : "✎ Change"
    const channels = [...new Set(group.map(x => x.channel))]
    const tokens = [...new Set(group.map(x => x.token))]
    return <tr key={f.key}>
      <td data-label="Dish"><b>{f.dishId}</b> {f.recipe[0]?.cells[1] ?? f.menu[0]?.cells[1]}</td>
      <td data-label="Menu">{channels.join(", ")}</td>
      <td data-label="Allergen">{tokens.length > 1 ? tokens.length + " allergens" : f.token.replaceAll("_"," ")}</td>
      <td data-label="Menu claim">{group.length > 1 ? "See evidence" : f.observed}</td>
      <td data-label="Recipe">{f.expected}</td>
      <td data-label="Status"><details><summary>{status}</summary>
        {f.kind === "Needs review" && f.issues.map((i,n) => <p key={n}>{i.file} · Line {i.line} · {i.field} — {i.message} {i.recovery}</p>)}
        {group.map(item => <p key={item.key}>{message(item)}</p>)}
        {channels.map(channel => <Sources key={channel} title={channel} rows={group.find(x => x.channel === channel)!.menu}/>)}
        <Sources title="Recipe evidence" rows={f.recipe}/>
      </details></td>
    </tr>
  })}</tbody></table>
}

export function App() {
  const [state, setState] = useState<ReadState>({ generation: 0, pending: false, current: undefined })
  const latest = useRef(state)
  const [files, setFiles] = useState<Partial<Record<Slot, File>>>({})
  async function read(selected?: typeof files) {
    const pending = beginRead(latest.current)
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
  const findings = session?.findings ?? []
  const matches = findings.filter(f => f.kind === "Match")
  const changes = findings.filter(f => f.kind !== "Match")
  const counts = (channel: string) => {
    const items = changes.filter(f => f.channel === channel)
    const differences = items.filter(f => f.kind === "Change").length
    const reviews = new Set(items.filter(f => f.kind === "Needs review").map(f => f.dishId)).size
    return differences + " differences, " + reviews + " dishes to review"
  }
  return <main aria-busy={state.pending}>
    <header><h1>MenuSafe</h1><span>UK · 14 allergen groups</span></header>
    <p>Compare your website and delivery menus with your recipe records.</p>
    <div className="files">{slots.map(slot => <section key={slot}>
      <label>{slot} CSV<input type="file" accept=".csv" disabled={state.pending}
        onChange={e => setFiles({ ...files, [slot]: e.target.files?.[0] })}/></label>
      <a download={slot + ".csv"} href={template(slot)}>Download template</a>
    </section>)}</div>
    <p>Replace the fictional example row in each template before importing.</p>
    <button disabled={state.pending} onClick={() => read()}>Load demo</button>
    <button disabled={state.pending || !slots.some(slot => files[slot])} onClick={() => read(files)}>Compare files</button>
    <div role="status">{state.pending ? "Reading files…" : session && <h2>Website has {counts("website")} and delivery has {counts("delivery")}.</h2>}</div>
    {session && !state.pending && <>
      {slots.map(slot => {
        const result = session.inputs[slot]
        const issues = result.ok ? [...result.value.warnings, ...result.value.issues] : result.issues
        return <section key={slot}><b>{slot}</b> · {result.ok ? result.value.header.file : result.issues[0].file}
          {issues.map((i,n) => <p key={n}>{i.line && "Line " + i.line + " · "}{i.field} {i.message} {i.recovery}</p>)}
        </section>
      })}
      {changes.length > 0 && <Review findings={changes}/>}
      {matches.length > 0 && <details><summary>{matches.length} matches</summary><Review findings={matches}/></details>}
    </>}
  </main>
}
