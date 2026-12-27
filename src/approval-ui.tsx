import { useEffect, useRef, useState } from "react"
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
  const [revoked, setRevoked] = useState(false)
  const [revoking, setRevoking] = useState(false)
  const decision = useRef<HTMLParagraphElement>(null)
  const alias = useRef<HTMLInputElement>(null)
  const alert = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (revoking) alias.current?.focus()
  }, [revoking])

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
    setRevoked(!!approved)
    setRevoking(false)
    onChange(result.value)
    decision.current?.focus()
  }

  return <form onSubmit={submit} aria-label={finding.dishId + " " + finding.channel + " " + finding.token}>
    <p ref={decision} tabIndex={-1} role="status">
      {approved ? <strong>Approved by {approved.alias}: {approved.reason}</strong> : revoked && "Approval revoked."}
    </p>
    <p><strong>{finding.token.replaceAll("_", " ")}</strong> · Before {finding.observed} → After {finding.expected}</p>
    <p>{describeEdit(finding)}</p>
    {approved && <button type="button" aria-expanded={revoking}
      style={{ borderColor: "transparent", background: "transparent", paddingInline: 0 }}
      onClick={() => {
        setRevoking(!revoking)
        setError("")
      }}>{revoking ? "Cancel revocation" : "Revoke this correction"}</button>}
    {!approved && finding.requiresChecks && <fieldset>
      <legend>Confirm both checks before weakening this warning</legend>
      <label className="confirmation"><input type="checkbox" name="supplier"/> Supplier checked</label>
      <label className="confirmation"><input type="checkbox" name="kitchen"/> Kitchen checked</label>
    </fieldset>}
    {(!approved || revoking) && <>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 20rem), 1fr))", gap: "0 16px" }}>
    <label>Name (made up for the demo)<input ref={alias} name="alias" required autoComplete="off"
      value={name} onChange={event => setDraftName(event.target.value)}/></label>
    <label>Reason for {approved ? "revoking" : "approving"} this correction<input name="reason" required/></label>
    </div>
    <p role="alert" ref={alert} tabIndex={-1}>{error}</p>
    <button type="submit" className={approved ? "revoke" : "approve"}>
      {approved ? "Revoke approval" : "Approve correction"}
    </button>
    </>}
  </form>
}
