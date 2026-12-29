import { incomeTxns, monthKey, peerApp, purchaseDate, type IncomeEntry, type Txn } from "./transactions"

export { merchantKey } from "./merchant"

/** This month through today vs. last month over the same number of days (capped at last month's length). */
export function sameDaysCompare(txs: Txn[], today: Date, pick: (t: Txn) => number): { thisMonth: number; lastMonthToDate: number; delta: number } {
  const thisKey = monthKey(today)
  const lastKey = monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1))
  const daysInLast = new Date(today.getFullYear(), today.getMonth(), 0).getDate()
  const thisCap = today.getDate()
  const lastCap = Math.min(thisCap, daysInLast)
  let thisMonth = 0
  let lastMonthToDate = 0
  for (const t of txs) {
    const pd = purchaseDate(t)
    const day = Number(pd.slice(8, 10))
    const mk = pd.slice(0, 7)
    if (mk === thisKey && day <= thisCap) thisMonth += pick(t)
    else if (mk === lastKey && day <= lastCap) lastMonthToDate += pick(t)
  }
  return { thisMonth, lastMonthToDate, delta: thisMonth - lastMonthToDate }
}

export function incomeBySource(
  txs: Txn[],
  month: string,
): Array<{ source: string; kind: "payroll" | "peer" | "other"; total: number; entries: IncomeEntry[] }> {
  const byId = new Map(txs.map((t) => [t.transaction_id, t]))
  const groups = new Map<string, { source: string; kind: "payroll" | "peer" | "other"; total: number; entries: IncomeEntry[] }>()
  for (const e of incomeTxns(txs, month)) {
    const t = byId.get(e.transaction_id)
    const kind = t?.pfc_primary === "INCOME" ? "payroll" : t && peerApp(t) ? "peer" : "other"
    const id = `${kind}|${e.source}`
    const g = groups.get(id) ?? { source: e.source, kind, total: 0, entries: [] }
    groups.set(id, g)
    g.total += e.amount
    g.entries.push(e)
  }
  return [...groups.values()].sort((a, b) => b.total - a.total)
}
