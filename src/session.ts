import { compare } from "./compare"
import type { Inputs, ReadState, Rules, Session } from "./types"

export function load(previous: Session | undefined, inputs: Inputs, rules: Rules, at: string): Session {
  const revision = (previous?.revision ?? 0) + 1
  const history = previous ? [...previous.history, {
    action: "reset" as const, revision, at, profile: rules.profile, version: rules.version,
    reason: previous.rules.profile !== rules.profile ? "Profile changed" :
      previous.rules.version !== rules.version ? "Rules changed" : "Inputs replaced"
  }] : []
  return { revision, inputs, rules, history, findings: compare(inputs, rules, revision) }
}

export function beginRead(state: ReadState): ReadState {
  return { ...state, generation: state.generation + 1, pending: true }
}

export function finishRead(state: ReadState, generation: number, inputs: Inputs, rules: Rules, at: string): ReadState {
  if (!state.pending || generation !== state.generation) return state
  return { generation, pending: false, current: load(state.current, inputs, rules, at) }
}
