import { useEffect, useRef, useState } from "react"
import { UK } from "./rules"
import { beginRead, finishRead } from "./session"
import { active } from "./approval"
import { Downloads } from "./download"
import { Files, readFiles } from "./files"
import type { Selection } from "./files"
import { Review } from "./review"
import type { ReadState, Session } from "./types"
import "./style.css"

export function App() {
  const [state, setState] = useState<ReadState>({ generation: 0, pending: false, current: undefined })
  const latest = useRef(state)
  const summaryHeading = useRef<HTMLHeadingElement>(null)
  const focusAfterRead = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!state.pending && state.generation === focusAfterRead.current) {
      summaryHeading.current?.focus()
      focusAfterRead.current = undefined
    }
  }, [state.generation, state.pending])

  function updateSession(next: Session) {
    if (latest.current.pending || latest.current.current?.revision !== next.revision) return
    latest.current = { ...latest.current, current: next }
    setState(latest.current)
  }
  async function read(selected?: Selection, replacing = false) {
    const pending = beginRead(latest.current)
    focusAfterRead.current = replacing ? pending.generation : undefined
    latest.current = pending
    setState(pending)
    const inputs = await readFiles(selected)
    latest.current = finishRead(latest.current, pending.generation, inputs, UK, new Date().toISOString())
    setState(latest.current)
  }
  const session = state.current
  return <>
    <header><div className="bar">
      <h2>MenuSafe</h2>
      <span>UK 14 allergens</span>
      <span className="privacy">
        <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/>
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>
        Your files stay on this device
      </span>
    </div></header>
    <main aria-busy={state.pending}>
      <div className="workspace">
        <Files inputs={session?.inputs} pending={state.pending} approvals={session ? active(session).size : 0} onRead={read}/>
        {state.pending && <p role="status">Reading files…</p>}
        {session && !state.pending && <Review key={session.revision} session={session}
          onChange={updateSession} headingRef={summaryHeading}/>}
      </div>
      {session && !state.pending && <Downloads session={session}/>}
    </main>
  </>
}
