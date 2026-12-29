import { incomeTxns, monthKey, type Txn } from "./transactions"

export interface IncomeMonth {
  month: string
  total: number
  /** False when the synced history starts partway through, so the total is likely short. */
  full: boolean
}

/** Up to `count` months ending with the current one, oldest first, limited to what has synced. */
export function incomeMonths(txs: Txn[], now: Date, count = 6): IncomeMonth[] {
  const earliest = txs.reduce((m, t) => (t.date < m ? t.date : m), `${monthKey(now)}-99`)
  const out: IncomeMonth[] = []
  for (let k = count - 1; k >= 0; k--) {
    const month = monthKey(new Date(now.getFullYear(), now.getMonth() - k, 1))
    if (month < earliest.slice(0, 7) && k > 0) continue
    const total = incomeTxns(txs, month).reduce((s, e) => s + e.amount, 0)
    out.push({ month, total, full: earliest <= `${month}-01` })
  }
  return out
}

/** How `month` compares with the one before. The current month is matched to the same days of last month.
 * Null when last month isn't fully synced. */
export function incomeChange(txs: Txn[], months: IncomeMonth[], month: string, now: Date): number | null {
  const i = months.findIndex((m) => m.month === month)
  const prev = months[i - 1]
  if (i < 1 || !prev.full) return null
  if (month !== monthKey(now)) return months[i].total - prev.total
  const prevToDate = incomeTxns(txs, prev.month)
    .filter((e) => Number(e.date.slice(8, 10)) <= now.getDate())
    .reduce((s, e) => s + e.amount, 0)
  return months[i].total - prevToDate
}
