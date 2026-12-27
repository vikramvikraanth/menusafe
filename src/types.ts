export type Channel = "website" | "delivery"
export type Slot = "recipes" | Channel
export type Profile = "UK" | "IN"
export type Claim = "Contains" | "May contain" | "Not declared"
export type State = Claim | "Unknown"
export interface Source {
  readonly slot: Slot
  readonly file: string
  readonly bytes: Uint8Array
}
export interface Row {
  readonly slot: Slot
  readonly file: string
  readonly line: number
  readonly cells: readonly string[]
}
export interface Issue {
  readonly code: "missing" | "size" | "encoding" | "syntax" | "header" |
    "width" | "value" | "duplicate" | "ambiguous" | "evidence" |
    "stale" | "checks" | "formula" | "decision"
  readonly file: string
  readonly line?: number
  readonly field?: string
  readonly message: string
  readonly recovery: string
}
export type Result<T> = { readonly ok: true, readonly value: T } |
  { readonly ok: false, readonly issues: readonly [Issue, ...Issue[]] }
export interface Table {
  readonly header: Row
  readonly rows: readonly Row[]
  readonly warnings: readonly Issue[]
  readonly issues: readonly Issue[]
}
export type Inputs = Readonly<Record<Slot, Result<Table>>>
export interface Rules {
  readonly profile: Profile
  readonly version: string
  readonly groups: ReadonlyMap<string, readonly string[]>
  readonly threshold: (value: string, unit: string) => boolean | "Unknown"
}
export interface Evidence {
  readonly group: string
  readonly token: string
  readonly state: State
  readonly knownPresence: readonly Row[]
  readonly issues: readonly Issue[]
}
export interface Trace {
  readonly key: string
  readonly revision: number
  readonly profile: Profile
  readonly version: string
  readonly channel: Channel
  readonly dishId: string
  readonly group: string
  readonly token: string
  readonly menu: readonly Row[]
  readonly recipe: readonly Row[]
  readonly reason: string
}
export type Difference = "Understated presence" | "Omission" |
  "Overstated presence" | "Missing precaution" |
  "Possible over-declaration" | "Unsupported precaution"
export type Finding = Trace & (
  | { kind: "Match", observed: Claim, expected: Claim }
  | { kind: "Needs review", observed: State, expected: State,
      issues: readonly [Issue, ...Issue[]], knownPresence: readonly Row[] }
  | { kind: "Change", observed: Claim, expected: Claim,
      label: Difference, requiresChecks: boolean })
export interface Decision {
  readonly action: "approve" | "revoke"
  readonly key: string
  readonly alias: string
  readonly reason: string
  readonly at: string
  readonly supplierChecked: boolean
  readonly kitchenChecked: boolean
}
export type Entry = (Decision & {
  readonly trace: Trace, readonly before: Claim, readonly after: Claim
}) | { readonly action: "reset", readonly at: string,
       readonly revision: number, readonly profile: Profile,
       readonly version: string, readonly reason: string }
export interface Session {
  readonly revision: number
  readonly inputs: Inputs
  readonly rules: Rules
  readonly findings: readonly Finding[]
  readonly history: readonly Entry[]
}
export type Output = "website.csv" | "delivery.csv" | "history.csv"
export interface ReadState {
  readonly generation: number
  readonly pending: boolean
  readonly current: Session | undefined
}
