import type { LabelId } from "./labels"
import { merchantKey } from "./merchant"
import { isRuleable, type MerchantRules } from "./rules"
import { isPeerPayment, type CategoryOverrides, type Txn } from "./transactions"

/** One saved write: a per-transaction answer (null clears it) or a merchant rule. */
export type Change = { kind: "txn"; id: string; label: LabelId | null } | { kind: "rule"; key: string; label: LabelId }

export interface RelabelRequest {
  id: string
  label: LabelId
  applyToMerchant: boolean
}

export interface RelabelFailure extends RelabelRequest {
  seq: number
  merchant: string
  /** True when some of the writes stuck before one failed. */
  partial: boolean
}

export interface RelabelState {
  /** What the server is known to hold. */
  perTxn: CategoryOverrides
  rules: MerchantRules
  /** Picks still being saved, oldest first; shown on top of the server values. */
  pending: Array<{ seq: number; changes: Change[] }>
  failed: RelabelFailure[]
  /** Newest pick per transaction and per merchant rule, so an older failure never offers to retry over a newer choice. */
  latest: Record<string, number>
}

export const emptyRelabelState = (): RelabelState => ({ perTxn: {}, rules: {}, pending: [], failed: [], latest: {} })

/** A merchant rule only makes sense when `withRules` would actually apply it to this charge. */
export function canRuleTxn(t: Txn): boolean {
  return isRuleable(merchantKey(t)) && !isPeerPayment(t)
}

/** The writes one pick needs, in the order they are saved. */
export function planRelabel(t: Txn | undefined, { id, label, applyToMerchant }: RelabelRequest): Change[] {
  if (t && applyToMerchant && canRuleTxn(t)) return [{ kind: "rule", key: merchantKey(t), label }, { kind: "txn", id, label: null }]
  return [{ kind: "txn", id, label }]
}

export function applyChanges(perTxn: CategoryOverrides, rules: MerchantRules, changes: Change[]): { perTxn: CategoryOverrides; rules: MerchantRules } {
  const outTxn: CategoryOverrides = { ...perTxn }
  const outRules: MerchantRules = { ...rules }
  for (const c of changes) {
    if (c.kind === "rule") outRules[c.key] = c.label
    else if (c.label === null) delete outTxn[c.id]
    else outTxn[c.id] = c.label
  }
  return { perTxn: outTxn, rules: outRules }
}

/** What the screen should show: the server values with every in-flight pick applied. */
export function visibleLabels(s: RelabelState) {
  return applyChanges(s.perTxn, s.rules, s.pending.flatMap((p) => p.changes))
}

const ruleSlot = (key: string) => `rule:${key}`

export function startRelabel<S extends RelabelState>(s: S, seq: number, req: RelabelRequest, changes: Change[]): S {
  const rules = changes.flatMap((c) => (c.kind === "rule" ? [c.key] : []))
  const latest = { ...s.latest, [req.id]: seq }
  for (const key of rules) latest[ruleSlot(key)] = seq
  const failed = s.failed.filter((f) => f.id !== req.id && !(f.applyToMerchant && rules.includes(f.merchant)))
  return { ...s, pending: [...s.pending, { seq, changes }], failed, latest }
}

/** One write reached the server: fold it into the server values. */
export function changeSaved<S extends RelabelState>(s: S, seq: number, change: Change): S {
  const pending = s.pending.map((p) => (p.seq === seq ? { seq, changes: p.changes.filter((c) => c !== change) } : p)).filter((p) => p.changes.length > 0)
  return { ...s, ...applyChanges(s.perTxn, s.rules, [change]), pending }
}

/** A write failed: drop whatever of this pick has not been saved (the rollback) and remember it. */
export function relabelFailed<S extends RelabelState>(s: S, failure: RelabelFailure): S {
  const pending = s.pending.filter((p) => p.seq !== failure.seq)
  const superseded = s.latest[failure.id] !== failure.seq || (failure.applyToMerchant && (s.latest[ruleSlot(failure.merchant)] ?? 0) > failure.seq)
  return { ...s, pending, failed: superseded ? s.failed : [...s.failed, failure] }
}

export function dismissFailure<S extends RelabelState>(s: S, seq: number): S {
  return { ...s, failed: s.failed.filter((f) => f.seq !== seq) }
}
