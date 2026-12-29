import type { BankAccount } from "./plaid"
import type { Txn } from "./transactions"
import { supabase } from "./supabase"

export interface Snapshot { account_id: string; day: string; current: number | null; available: number | null; type: string }
export interface ManualAccount { id: string; name: string; type: "cash" | "investment" | "credit" | "other"; balance: number; updated_at: string }
export type Bucket = "cash" | "investments" | "credit"

export function bucketOf(type: string): Bucket {
  if (type === "investment" || type === "brokerage") return "investments"
  if (type === "credit" || type === "loan") return "credit"
  return "cash"
}

export function signedBalance(type: string, current: number | null, available: number | null): number {
  if (type === "depository") return available ?? current ?? 0
  const v = current ?? 0
  return bucketOf(type) === "credit" ? -v : v
}

export function totalOf(accounts: BankAccount[], manual: ManualAccount[]): { total: number; byBucket: Record<Bucket, number> } {
  const byBucket: Record<Bucket, number> = { cash: 0, investments: 0, credit: 0 }
  for (const a of accounts) byBucket[bucketOf(a.type)] += signedBalance(a.type, a.current, a.available)
  for (const m of manual) {
    const t = m.type === "investment" ? "investment" : m.type === "credit" ? "credit" : "other"
    byBucket[bucketOf(t)] += signedBalance(t, m.balance, null)
  }
  return { total: byBucket.cash + byBucket.investments + byBucket.credit, byBucket }
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export function daySeries(snaps: Snapshot[], manualTotal: number, today: Date = new Date()): Array<{ day: string; total: number }> {
  if (!snaps.length) return []
  const end = iso(today)
  // Snapshots stamped after today (UTC evening syncs) count as today.
  const sorted = snaps.map((s) => (s.day > end ? { ...s, day: end } : s)).sort((a, b) => a.day.localeCompare(b.day))
  const [y, m, d] = sorted[0].day.split("-").map(Number)
  const latest = new Map<string, number>()
  const out: Array<{ day: string; total: number }> = []
  let i = 0
  for (let cur = new Date(y, m - 1, d); iso(cur) <= end; cur.setDate(cur.getDate() + 1)) {
    const day = iso(cur)
    while (i < sorted.length && sorted[i].day <= day) {
      const s = sorted[i++]
      latest.set(s.account_id, signedBalance(s.type, s.current, s.available))
    }
    let total = manualTotal
    for (const v of latest.values()) total += v
    out.push({ day, total })
  }
  return out
}

/** Balance history with a head start: snapshots only exist since the user linked, so days before the
 * first snapshot are rebuilt by walking transactions backwards from today's balances (a balance on day D
 * is today's balance plus everything that left the account after D). Investments have no cash flow in
 * the feed, so they stay flat in the rebuilt part. Real snapshots win wherever they exist. */
export function historySeries(
  accounts: BankAccount[],
  txs: Txn[],
  snaps: Snapshot[],
  manualTotal: number,
  today: Date = new Date(),
  maxDays = 365,
): Array<{ day: string; total: number }> {
  const real = daySeries(snaps, manualTotal, today)
  const end = iso(today)
  const firstReal = real[0]?.day ?? end
  const flow = txs.filter((t) => accounts.some((a) => a.account_id === t.account_id))
  if (!flow.length) return real
  const earliestTxn = flow.reduce((m, t) => (t.date < m ? t.date : m), end)
  const floor = new Date(today)
  floor.setDate(floor.getDate() - maxDays)
  const start = earliestTxn > iso(floor) ? earliestTxn : iso(floor)
  if (start >= firstReal) return real
  const [y, m, d] = start.split("-").map(Number)
  const days: string[] = []
  for (let cur = new Date(y, m - 1, d); iso(cur) < firstReal; cur.setDate(cur.getDate() + 1)) days.push(iso(cur))
  const rebuilt: Array<{ day: string; total: number }> = []
  for (const day of days) {
    let total = manualTotal
    for (const a of accounts) {
      const now = signedBalance(a.type, a.current, a.available)
      if (bucketOf(a.type) === "investments") { total += now; continue }
      let after = 0
      for (const t of flow) if (t.account_id === a.account_id && t.date > day) after += t.amount
      total += now + after
    }
    rebuilt.push({ day, total })
  }
  return [...rebuilt, ...real]
}

/** One account's signed balance at the end of `day`: the latest snapshot on or before it, else rebuilt from
 * transactions (today's balance plus everything that left the account after `day`). Investments stay flat when rebuilt. */
export function balanceOn(a: BankAccount, day: string, txs: Txn[], snaps: Snapshot[]): number {
  let best: Snapshot | null = null
  for (const s of snaps) if (s.account_id === a.account_id && s.day <= day && (!best || s.day > best.day)) best = s
  if (best) return signedBalance(best.type, best.current, best.available)
  const now = signedBalance(a.type, a.current, a.available)
  if (bucketOf(a.type) === "investments") return now
  let after = 0
  for (const t of txs) if (t.account_id === a.account_id && t.date > day) after += t.amount
  return now + after
}

/** The same days as `series`, split into cash / investments / credit (manual accounts held flat). */
export function bucketSeries(
  series: Array<{ day: string }>,
  accounts: BankAccount[],
  manual: ManualAccount[],
  txs: Txn[],
  snaps: Snapshot[],
): Array<Record<Bucket, number>> {
  const flat = totalOf([], manual).byBucket
  return series.map(({ day }) => {
    const out: Record<Bucket, number> = { ...flat }
    for (const a of accounts) out[bucketOf(a.type)] += balanceOn(a, day, txs, snaps)
    return out
  })
}

export function monthDelta(series: Array<{ day: string; total: number }>, today: Date = new Date()): number | null {
  const prefix = iso(today).slice(0, 7)
  const first = series.find((s) => s.day.startsWith(prefix))
  const last = series[series.length - 1]
  if (!first || !last) return null
  return last.total - first.total
}

export async function readSnapshots(sinceIso: string): Promise<Snapshot[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from("balance_snapshots")
    .select("account_id, day, current, available, type")
    .gte("day", sinceIso)
    .order("day", { ascending: true })
  if (error || !data) return []
  return data.map((r) => ({
    ...r,
    current: r.current == null ? null : Number(r.current),
    available: r.available == null ? null : Number(r.available),
  })) as Snapshot[]
}

export async function readManualAccounts(): Promise<ManualAccount[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from("manual_accounts").select("id, name, type, balance, updated_at")
  if (error || !data) return []
  return data.map((r) => ({ ...r, balance: Number(r.balance) })) as ManualAccount[]
}

export async function upsertManualAccount(a: Omit<ManualAccount, "updated_at" | "id"> & { id?: string }): Promise<void> {
  if (!supabase) return
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return
  const row = { ...a, user_id: auth.user.id, updated_at: new Date().toISOString() }
  const { error } = await supabase.from("manual_accounts").upsert(row)
  if (error) throw error
}

export async function deleteManualAccount(id: string): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from("manual_accounts").delete().eq("id", id)
  if (error) throw error
}
