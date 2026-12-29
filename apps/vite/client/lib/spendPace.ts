import { categoryOf, purchaseDate, type CategoryOverrides, type Txn } from "./transactions"

const pad = (n: number) => String(n).padStart(2, "0")
const monthStr = (y: number, m0: number) => `${y}-${pad(m0 + 1)}`
const daysIn = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate()

/** Cumulative spend for one month by purchase date: element i = total spent through day i+1. Length = `upTo` days. */
export function cumulativeSpend(txs: Txn[], overrides: CategoryOverrides | undefined, year: number, month0: number, upTo: number): number[] {
  const key = monthStr(year, month0)
  const perDay = new Array<number>(upTo).fill(0)
  for (const t of txs) {
    const amt = Number(t.amount)
    if (!(amt > 0)) continue
    const pd = purchaseDate(t)
    if (pd.slice(0, 7) !== key || !categoryOf(t, overrides)) continue
    const day = Number(pd.slice(8, 10))
    if (day <= upTo) perDay[day - 1] += amt
  }
  let run = 0
  return perDay.map((v) => (run += v))
}

/**
 * Your usual pace: the average cumulative curve of the last `months` full months, stretched to this month's length.
 * Only months that the synced history fully covers count (a half-synced month would understate it).
 * Returns null when no prior month qualifies.
 */
export function usualPace(txs: Txn[], overrides: CategoryOverrides | undefined, now: Date, months = 3): number[] | null {
  if (!txs.length) return null
  const earliest = txs.reduce((m, t) => (purchaseDate(t) < m ? purchaseDate(t) : m), "9999-99-99")
  const target = daysIn(now.getFullYear(), now.getMonth())
  const curves: number[][] = []
  for (let k = 1; k <= months; k++) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1)
    const y = d.getFullYear()
    const m0 = d.getMonth()
    if (earliest > `${monthStr(y, m0)}-01`) continue // not fully covered
    const len = daysIn(y, m0)
    const curve = cumulativeSpend(txs, overrides, y, m0, len)
    if (curve[len - 1] <= 0) continue
    // Stretch to the target month length so day i of this month lines up proportionally.
    curves.push(Array.from({ length: target }, (_, i) => curve[Math.min(len - 1, Math.round(((i + 1) / target) * len) - 1)]))
  }
  if (!curves.length) return null
  return Array.from({ length: target }, (_, i) => curves.reduce((s, c) => s + c[i], 0) / curves.length)
}
