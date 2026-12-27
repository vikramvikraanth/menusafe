import { useRef, useState } from "react"
import type { FormEvent } from "react"
import { active, decide, describeEdit } from "./approval"
import type { Finding, Session } from "./types"

export function Approval({ finding, session, onChange }: {
  finding: Extract<Finding, { kind: "Change" }>
  session: Session
  onChange: (next: Session) => void
}) {
  const approved = active(session).get(finding.key)
  const lastApproval = [...session.history].reverse().find(entry => entry.action === "approve")
  const [draftName, setDraftName] = useState<string>()
  const name = draftName ?? (lastApproval?.action === "approve" ? lastApproval.alias : "")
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
    setDraftName(undefined)
    setError("")
    onChange(result.value)
  }

  return <form onSubmit={submit} aria-label={finding.dishId + " " + finding.channel + " " + finding.token}>
    <p><strong>{approved ? "Approved" : "Proposed correction"}</strong> · {finding.token.replaceAll("_", " ")}
      {" — "}{finding.observed} → {finding.expected}</p>
    <p>{describeEdit(finding)}</p>
    {approved && <p role="status">Approved by {approved.alias}: {approved.reason}</p>}
    {!approved && finding.requiresChecks && <fieldset>
      <legend>Confirm both checks before weakening this warning</legend>
      <label className="confirmation"><input type="checkbox" name="supplier"/> Supplier checked</label>
      <label className="confirmation"><input type="checkbox" name="kitchen"/> Kitchen checked</label>
    </fieldset>}
    <label>Name (made up for the demo)<input name="alias" required autoComplete="off"
      value={name} onChange={event => setDraftName(event.target.value)}/></label>
    <label>Reason for {approved ? "revoking" : "approving"} this correction<input name="reason" required/></label>
    <p role="alert" ref={alert} tabIndex={-1}>{error}</p>
    <button type="submit" className={approved ? "revoke" : "approve"}
      style={{ background: approved ? "white" : "#174c82", color: approved ? "#174c82" : "white" }}>
      {approved ? "Revoke approval" : "Approve correction"}
    </button>
  </form>
}
