import { active } from "./approval"
import { serialize } from "./export"
import type { Output, Session } from "./types"

const outputs: Output[] = ["website.csv", "delivery.csv", "history.csv"]

function save(name: Output, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function Downloads({ session }: { session: Session }) {
  const approved = active(session)
  const copies = outputs.map(name => ({ name, result: serialize(session, name) }))
  return <section aria-label="Downloads" className="downloads">
    {(["website", "delivery"] as const).map(channel => {
      const findings = session.findings.filter(f => f.channel === channel)
      const reviews = new Set(findings.filter(f => f.kind === "Needs review").map(f => f.dishId))
      const pending = findings.filter(f => f.kind === "Change" && !approved.has(f.key)).length
      const comparable = session.inputs.recipes.ok && session.inputs[channel].ok
      return <div key={channel}>
        <b>{channel === "website" ? "Website" : "Delivery"}</b>
        <small>{comparable ? reviews.size + " to review · " + pending + " unapplied" : "Could not be compared"}</small>
      </div>
    })}
    {copies.map(({ name, result }) => {
      return <div key={name}>
        <button disabled={!result.ok} onClick={() => { if (result.ok) save(name, result.value) }}>Download {name}</button>
        {!result.ok && result.issues.map((issue, index) => <p key={index}>
          {issue.file} {issue.line && "line " + issue.line} {issue.field} · {issue.message} {issue.recovery}
        </p>)}
      </div>
    })}
  </section>
}
