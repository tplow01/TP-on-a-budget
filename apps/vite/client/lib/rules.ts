import { supabase } from "./supabase"
import { isLabelId, type LabelId } from "./labels"
import { merchantKey } from "./merchant"
import { PEER_APPS, isPeerPayment, type CategoryOverrides, type Txn } from "./transactions"

/** "Always label this merchant as X", keyed by cleaned merchant name. */
export type MerchantRules = Record<string, LabelId>

/** Peer-app and nameless merchants can't carry a rule: the merchant is the app (or nobody), not what it was for. */
export function isRuleable(key: string): boolean {
  const k = key.trim().toLowerCase()
  return k !== "" && k !== "unknown" && !PEER_APPS.some((app) => k.includes(app))
}

/**
 * Per-transaction answers plus the rules, as one map every `categoryOf(t, overrides)` call site already understands.
 * A per-transaction answer always wins; peer payments and nameless merchants are never ruled.
 */
export function withRules(txs: Txn[], perTxn: CategoryOverrides, rules: MerchantRules): CategoryOverrides {
  if (Object.keys(rules).length === 0) return perTxn
  const out: CategoryOverrides = { ...perTxn }
  for (const t of txs) {
    if (out[t.transaction_id] || isPeerPayment(t)) continue
    const key = merchantKey(t)
    const label = isRuleable(key) ? rules[key] : undefined
    if (label) out[t.transaction_id] = label
  }
  return out
}

export async function readMerchantRules(): Promise<MerchantRules> {
  if (!supabase) return {}
  const { data, error } = await supabase.from("merchant_rules").select("merchant_key, label")
  if (error) throw error
  const out: MerchantRules = {}
  for (const r of data ?? []) if (isLabelId(r.label)) out[r.merchant_key] = r.label
  return out
}

/** Save (or clear, with label null) the rule for one merchant. Ignored for merchants that can't carry a rule; throws when it did not save. */
export async function setMerchantRule(key: string, label: LabelId | null): Promise<void> {
  if (!supabase || !isRuleable(key)) return
  if (label === null) {
    const { error } = await supabase.from("merchant_rules").delete().eq("merchant_key", key)
    if (error) throw error
    return
  }
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error("Not signed in")
  const { error } = await supabase.from("merchant_rules").upsert({ user_id: auth.user.id, merchant_key: key, label, updated_at: new Date().toISOString() }, { onConflict: "user_id,merchant_key" })
  if (error) throw error
}
