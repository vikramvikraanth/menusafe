import { useRef, useState } from "react"
import type { FormEvent } from "react"
import { active, decide } from "./approval"
import type { Finding, Session } from "./types"

export function Approval({ finding, session, onChange }: {
  finding: Extract<Finding, { kind: "Change" }>
  session: Session
  onChange: (next: Session) => void
}) {
  const approved = active(session).has(finding.key)
  const [error, setError] = useState("")
  const alert = useRef<HTMLParagraphElement>(null)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const result = decide(session, {
      action: approved ? "revoke" : "approve", key: finding.key,
      alias: String(data.get("alias")), reason: String(data.get("reason")),
      at: new Date().toISOString(), supplierChecked: data.has("supplier"), kitchenChecked: data.has("kitchen")
    })
    if (!result.ok) {
      setError(result.issues[0].message)
      alert.current?.focus()
      return
    }
    form.reset()
    setError("")
    onChange(result.value)
  }

  return <form onSubmit={submit} aria-label={finding.dishId + " " + finding.channel + " " + finding.token}>
    <p><strong>{approved ? "Approved" : "Proposed correction"}</strong> · {finding.token.replaceAll("_", " ")}
      {" — "}{finding.observed} → {finding.expected}</p>
    {!approved && finding.requiresChecks && <fieldset>
      <legend>Confirm both checks before weakening this warning</legend>
      <label><input type="checkbox" name="supplier" style={{ width: "auto", display: "inline" }}/> Supplier checked</label>
      <label><input type="checkbox" name="kitchen" style={{ width: "auto", display: "inline" }}/> Kitchen checked</label>
    </fieldset>}
    <label>Fictional alias<input name="alias" required autoComplete="off"/></label>
    <label>Reason for {approved ? "revoking" : "approving"} this correction<input name="reason" required/></label>
    <p role="alert" ref={alert} tabIndex={-1}>{error}</p>
    <button type="submit">{approved ? "Revoke approval" : "Approve correction"}</button>
  </form>
}
