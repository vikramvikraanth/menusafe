import { Fragment, useLayoutEffect, useRef, useState } from "react"
import type { Ref } from "react"
import { Approval } from "./approval-ui"
import { active } from "./approval"
import { problems } from "./files"
import type { Channel, Finding, Inputs, Row, Session } from "./types"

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

function knownAllergens(group: readonly Finding[]) {
  return [...new Set(group.filter(f => f.kind === "Needs review" && f.knownPresence.length).map(f => f.token))]
}

export function groupedClaim(group: readonly Finding[], side: "expected" | "observed") {
  if (group.some(f => f[side] === "Unknown")) {
    const known = side === "expected" ? knownAllergens(group) : []
    return known.length ? "Unknown. Known allergens: " + known.join(", ") : "Unknown"
  }
  const claims: string[] = []
  for (const state of ["Contains", "May contain"] as const) {
    const names = new Set(group.filter(f => f[side] === state).map(f => f.token.replaceAll("_", " ")))
    if (names.size) claims.push(state + " " + [...names].join(", "))
  }
  return claims.join(". ") || "Not declared"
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

const menus = ["website", "delivery"] as const
const titles = { website: "Website", delivery: "Delivery" }
const icons = {
  "Change": "M4 16 16 4l4 4-12 12H4zM13 7l4 4",
  "Needs review": "M12 3 22 21H2zM12 9v5m0 3v.1",
  "Checks needed": "M9 5H5v16h14V5h-4M9 3h6v4H9zM9 11h6m-6 5h6",
  "Approved": "M4 12l5 5L20 6",
  "Match": "M4 9h16M4 15h16"
}

function Status({ status }: { status: keyof typeof icons }) {
  return <span className={"badge " + status.split(" ")[0]}>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path d={icons[status]}/></svg>{status}
  </span>
}

function Summary({ session, headingRef }: { session: Session, headingRef: Ref<HTMLHeadingElement> }) {
  const approvals = active(session)
  const changes = session.findings.filter(f => f.kind !== "Match")
  const failed = (["recipes", ...menus] as const).filter(slot => !session.inputs[slot].ok)
  function summary(channel: Channel) {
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
    const matches = session.findings.filter(f => f.channel === channel && f.kind === "Match").length
    const comparable = !failed.includes(channel) && !failed.includes("recipes")
    return {
      channel, comparable, differences, approved, reviews, matches,
      description: "Your " + channel + " menu " + (parts.length ? "has " + parts.join(" and ") : "matches the recipe records")
    }
  }
  const panels = menus.map(summary)
  const descriptions = panels.filter(panel => panel.comparable).map(panel => panel.description)
  const heading = failed.length ? "Could not load " + failed.map(slot => {
    const result = session.inputs[slot]
    return result.ok ? result.value.header.file : result.issues[0].file
  }).join(" and ") +
    (descriptions.length ? ". " + descriptions.join(". ") : "") : descriptions.join(". ")
  return <>
    <div role="status"><h1 ref={headingRef} tabIndex={-1}>{heading}.</h1></div>
    <div className="panels">{panels.map(panel => <section key={panel.channel}>
      <h2>{titles[panel.channel]}</h2>
      {panel.comparable ? <dl>
        <div><dt>Differences</dt><dd>{panel.differences}</dd></div>
        <div><dt>To review</dt><dd>{panel.reviews}</dd></div>
        <div><dt>Approved</dt><dd>{panel.approved}</dd></div>
        <div><dt>Matching</dt><dd>{panel.matches}</dd></div>
      </dl> : <p>Could not be compared</p>}
    </section>)}</div>
  </>
}

export function Review({ session, onChange, headingRef }: {
  session: Session
  onChange: (next: Session) => void
  headingRef: Ref<HTMLHeadingElement>
}) {
  const { inputs, findings } = session
  const approved = active(session)
  const [open, setOpen] = useState("")
  const [menu, setMenu] = useState("All")
  const [status, setStatus] = useState("Issues")
  const statusFilter = useRef<HTMLSelectElement>(null)
  const body = useRef<HTMLTableSectionElement>(null)
  const focusAfterClose = useRef<number | null>(null)
  useLayoutEffect(() => {
    const index = focusAfterClose.current
    if (index === null) return
    focusAfterClose.current = null
    const buttons = body.current?.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")
    const target = buttons?.[index] ?? buttons?.[index - 1] ?? statusFilter.current
    target?.focus()
  }, [open])
  const groups = new Map<string, Finding[]>()
  for (const f of findings) {
    const key = f.kind === "Needs review" ? JSON.stringify([f.dishId, f.issues.map(i => [i.file,i.line,i.field,i.code])]) : f.key
    const group = groups.get(key) ?? []
    group.push(f)
    groups.set(key, group)
  }

  function outcome(f: Finding) {
    if (approved.has(f.key)) return "Approved"
    return f.kind === "Change" && f.requiresChecks ? "Checks needed" : f.kind
  }

  const all = [...groups.values()]
  const rows = all.map(group => group.filter(f => menu === "All" || f.channel === menu))
    .filter(group => group.length).sort((a, b) => priority(a[0]) - priority(b[0]))
  const visible = rows.filter(([f]) => f.key === open || (status === "Issues" ? f.kind !== "Match" : outcome(f) === status))
  const statuses = ["Issues", "Change", "Needs review", "Checks needed", "Approved", "Match"]
  return <>
    <Summary session={session} headingRef={headingRef}/>
    {!all.length ? <p className="empty">No dishes to compare. Check the files and load them again.</p> : <>
    <div className="filters">
      <label>Menu<select value={menu} onChange={e => {
        setMenu(e.target.value)
        setOpen("")
      }}>
        <option value="All">All menus ({all.length})</option>
        {menus.map(channel => <option key={channel} value={channel}>
          {titles[channel]} ({all.filter(group => group.some(f => f.channel === channel)).length})
        </option>)}
      </select></label>
      <label>Status<select ref={statusFilter} value={status} onChange={e => {
        setStatus(e.target.value)
        setOpen("")
      }}>
        {statuses.map(item => <option key={item} value={item}>{item} ({rows.filter(([f]) =>
          item === "Issues" ? f.kind !== "Match" : outcome(f) === item).length})</option>)}
      </select></label>
      <span role="status">{visible.length} {visible.length === 1 ? "row" : "rows"}</span>
      {status !== "Match" && <button onClick={() => {
        statusFilter.current?.focus()
        setStatus("Match")
        setOpen("")
      }}>{rows.filter(([f]) => f.kind === "Match").length} matches</button>}
    </div>
    {!visible.length ? <p className="empty">No rows for these filters. Choose another menu or status.</p> :
    <table aria-label="Menu comparison"><thead><tr>
      {["Dish","Menu","Allergen","Menu says","Recipe says","Status"].map(h => <th key={h} scope="col">{h}</th>)}
    </tr></thead><tbody ref={body}>{visible.map((group, index) => {
      const f = group[0]
      const channels = [...new Set(group.map(x => x.channel))]
      const tokens = [...new Set(group.map(x => x.token))]
      const expanded = open === f.key
      const known = knownAllergens(group)
      return <Fragment key={f.key}><tr className={expanded ? "selected" : ""}>
        <td data-label="Dish"><b>{nameOf(f.recipe[0] ?? f.menu[0], inputs)}</b><small>{f.dishId}</small></td>
        <td data-label="Menu">{channels.map(channel => titles[channel]).join(", ")}</td>
        <td data-label="Allergen">{tokens.length > 1 ? "All groups" : f.token.replaceAll("_"," ")}</td>
        <td data-label="Menu says">{group.length > 1 ? groupedClaim(group, "observed") : f.observed}</td>
        <td data-label="Recipe says">{tokens.length > 1 ? groupedClaim(group, "expected") : f.expected}</td>
        <td data-label="Status"><button aria-expanded={expanded} onClick={event => {
          if (expanded) {
            focusAfterClose.current = index
            setOpen("")
          } else {
            setOpen(f.key)
            event.currentTarget.scrollIntoView({ block: "start" })
          }
        }}>
          <Status status={outcome(f)}/>
          {expanded ? "Close" : "Open"}
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d={expanded ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"}/></svg>
        </button></td>
      </tr>
      {expanded && <tr className="evidence"><td colSpan={6}>
        {f.kind === "Needs review" ? <>
          {problems(f.issues).map(text => <p key={text}>{text}</p>)}
          {known.length > 0 && <p>Known allergens: {known.join(", ")}</p>}
          <details><summary>All affected allergens ({tokens.length})</summary>{tokens.join(", ")}</details>
        </> : <p>{message(f)}</p>}
        <div className="sources"><div>
          {channels.map(channel => <Sources key={channel} title={titles[channel]} inputs={inputs} finding={f}
            rows={group.find(x => x.channel === channel)!.menu}/>)}
          </div><Sources title="Recipe evidence" rows={f.recipe} inputs={inputs} finding={f}/>
        </div>
        {f.kind === "Change" && <Approval finding={f} session={session} onChange={onChange}/>}
      </td></tr>}
      </Fragment>
      })}</tbody></table>}
    </>}
  </>
}
