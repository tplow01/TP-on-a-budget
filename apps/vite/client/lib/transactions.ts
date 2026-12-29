import { supabase } from "./supabase"
import { emptyCuts, type CategoryId } from "./budget"
import { BAND_DEFAULT_LABEL, BILL_LABELS, bandOf, isLabelId, plaidLabel, type LabelId } from "./labels"

/** A bank transaction synced by the plaid Edge Function. Positive amount = money out. */
export interface Txn {
  transaction_id: string
  account_id: string
  date: string
  name: string | null
  merchant_name: string | null
  amount: number
  pfc_primary: string | null
  pfc_detailed: string | null
  pending: boolean
  /** When the purchase was actually made; null/absent until synced or when the bank gives none. */
  authorized_date?: string | null
  datetime?: string | null
  pfc_confidence?: string | null
}

/** The day the purchase was made (authorized), falling back to the posted date. Use for spending; income uses `date`. */
export function purchaseDate(t: Pick<Txn, "date" | "authorized_date">): string {
  return t.authorized_date || t.date
}

/** Plaid files Zelle/Venmo/Cash App/PayPal payments under the generic
 * TRANSFER_IN/TRANSFER_OUT categories it also uses for moving your own money
 * between your own accounts — it can't tell the two apart. We can, roughly,
 * by looking for the app's name in the description. */
export const PEER_APPS = ["venmo", "zelle", "cash app", "cashapp", "paypal"]
export function peerApp(t: Pick<Txn, "name" | "merchant_name">): string | null {
  const hay = `${t.merchant_name ?? ""} ${t.name ?? ""}`.toLowerCase()
  return PEER_APPS.find((app) => hay.includes(app)) ?? null
}

/** A transfer to or from a person through a peer app, not a shop paid with PayPal. */
export const isPeerPayment = (t: Pick<Txn, "name" | "merchant_name" | "pfc_primary">) =>
  peerApp(t) !== null && (t.pfc_primary === "TRANSFER_OUT" || t.pfc_primary === "TRANSFER_IN")

/** Per-transaction answer the user picked by hand (a label, or a legacy band id), overriding the automatic guess.
 * Merchant rules are merged in at load time (see lib/rules.ts), so everything downstream sees one map. */
export type CategoryOverrides = Record<string, CategoryId | LabelId>

/** What this purchase was for, or null when it is not spending (income, transfers, card payments). */
export function labelOf(t: Pick<Txn, "transaction_id" | "pfc_primary" | "pfc_detailed" | "name" | "merchant_name">, overrides?: CategoryOverrides): LabelId | null {
  // Sending someone money via Venmo/Zelle etc. is real spending even though Plaid calls it a transfer.
  const base = plaidLabel(t) ?? (t.pfc_primary === "TRANSFER_OUT" && peerApp(t) ? "sent_to_people" : null)
  const o = overrides?.[t.transaction_id]
  if (!o) return base
  if (isLabelId(o)) return o
  if (!(o in BAND_DEFAULT_LABEL)) return base // stale or unknown stored value: ignore it
  // Legacy band-level override: keep Plaid's label when it already sits in that band.
  return base && bandOf(base) === o ? base : BAND_DEFAULT_LABEL[o]
}

const NEVER_REFUNDED: ReadonlySet<LabelId> = new Set<LabelId>([...BILL_LABELS, "sent_to_people", "unsorted"])

/** What this adds to spending: the price of a purchase, a minus for a shop's refund, 0 for anything else. */
export function spendAmount(t: Pick<Txn, "transaction_id" | "amount" | "pfc_primary" | "pfc_detailed" | "name" | "merchant_name">, overrides?: CategoryOverrides): number {
  const amount = Number(t.amount)
  const label = labelOf(t, overrides)
  if (!label || (amount < 0 && NEVER_REFUNDED.has(label))) return 0
  return amount
}

/** The Monopoly band this purchase rolls up into, or null when it is not spending. */
export function categoryOf(t: Pick<Txn, "transaction_id" | "pfc_primary" | "pfc_detailed" | "name" | "merchant_name">, overrides?: CategoryOverrides): CategoryId | null {
  const label = labelOf(t, overrides)
  return label ? bandOf(label) : null
}

/** Read this user's saved category overrides, keyed by transaction_id. */
export async function readCategoryOverrides(): Promise<CategoryOverrides> {
  if (!supabase) return {}
  const { data, error } = await supabase.from("transaction_categories").select("transaction_id, category")
  if (error) throw error
  return Object.fromEntries((data ?? []).map((r) => [r.transaction_id, r.category as CategoryId | LabelId]))
}

/** Save (or clear, with category null) the user's manual category for one transaction. Throws when it did not save. */
export async function setCategoryOverride(transactionId: string, category: CategoryId | LabelId | null): Promise<void> {
  if (!supabase) return
  if (category === null) {
    const { error } = await supabase.from("transaction_categories").delete().eq("transaction_id", transactionId)
    if (error) throw error
    return
  }
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error("Not signed in")
  const { error } = await supabase.from("transaction_categories").upsert({ transaction_id: transactionId, user_id: auth.user.id, category }, { onConflict: "transaction_id" })
  if (error) throw error
}

export interface IncomeEntry {
  transaction_id: string
  date: string
  source: string
  amount: number
}

/** Money coming in that's actually yours to spend: paychecks (Plaid INCOME)
 * and peer payments received via Zelle/Venmo/etc. Excludes plain transfers
 * between your own linked accounts, which Plaid also reports as inflows. */
export function isIncome(t: Pick<Txn, "amount" | "pfc_primary" | "name" | "merchant_name">): boolean {
  if (!(Number(t.amount) < 0)) return false
  if (t.pfc_primary === "INCOME") return true
  if (!isPeerPayment(t)) return false
  // Moving your own balance from the app to your bank is not being paid.
  const hay = `${t.merchant_name ?? ""} ${t.name ?? ""}`
  return !/cash ?out/i.test(hay) && !/paypal.*\btransfer\b/i.test(hay)
}

const titleCase = (s: string) => s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())

/** Who paid you — the merchant/employer name, or the P2P app when that's all Plaid gives us. */
function incomeSource(t: Pick<Txn, "name" | "merchant_name">): string {
  const named = t.merchant_name ?? t.name
  if (named) return named
  const app = peerApp(t)
  return app ? titleCase(app) : "Deposit"
}

/** Real income transactions in one calendar month, newest first. */
export function incomeTxns(txs: Txn[], month: string): IncomeEntry[] {
  return txs
    .filter((t) => t.date.slice(0, 7) === month && isIncome(t))
    .map((t) => ({ transaction_id: t.transaction_id, date: t.date, source: incomeSource(t), amount: -Number(t.amount) }))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`

/** Real spend per category for one calendar month, from actual bank transactions. */
export function actualByCategory(txs: Txn[], month: string, overrides?: CategoryOverrides): Record<CategoryId, number> {
  const out = emptyCuts()
  for (const t of txs) {
    if (purchaseDate(t).slice(0, 7) !== month) continue
    const cat = categoryOf(t, overrides)
    if (cat) out[cat] += spendAmount(t, overrides)
  }
  return out
}

export interface MonthPace {
  /** Real income and spend so far this month. */
  incomeSoFar: number
  spendSoFar: number
  /** Income at today's daily rate; spend is bills so far plus everyday spend at its daily rate. */
  projectedIncome: number
  projectedSpend: number
  projectedLeftover: number
}

/** "At this rate" — this month so far, extrapolated to a full month. Bills land
 * once, so only everyday spending is scaled. Pass `now` only in tests. */
export function monthPace(txs: Txn[], overrides?: CategoryOverrides, now = new Date()): MonthPace {
  const month = monthKey(now)
  const day = now.getDate()
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const incomeSoFar = incomeTxns(txs, month).reduce((s, i) => s + i.amount, 0)
  const spendSoFar = Object.values(actualByCategory(txs, month, overrides)).reduce((a, b) => a + b, 0)
  const scale = daysInMonth / day
  const projectedIncome = incomeSoFar * scale
  const bills = txs.reduce((s, t) => {
    const label = purchaseDate(t).slice(0, 7) === month ? labelOf(t, overrides) : null
    return label && BILL_LABELS.has(label) ? s + spendAmount(t, overrides) : s
  }, 0)
  const projectedSpend = bills + Math.max(0, spendSoFar - bills) * scale
  return { incomeSoFar, spendSoFar, projectedIncome, projectedSpend, projectedLeftover: projectedIncome - projectedSpend }
}

/** Transactions on or after `since` (YYYY-MM-DD). Empty when signed out or not synced yet; throws when the read fails. */
export async function readTransactions(since: string): Promise<Txn[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from("transactions")
    .select("transaction_id, account_id, date, name, merchant_name, amount, pfc_primary, pfc_detailed, pending, authorized_date, datetime, pfc_confidence")
    .gte("date", since)
    .order("date", { ascending: false })
    .limit(5000)
  if (error) throw error
  return (data ?? []) as Txn[]
}

/** Fired after bank data changes so Overview widgets reload. */
export const BANK_UPDATED_EVENT = "budget:bank-updated"
