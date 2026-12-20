import { describe, expect, it } from "vitest"
import { actualByCategory, incomeTxns, purchaseDate, type Txn } from "./transactions"
import { sameDaysCompare } from "./insights"
import { detectRecurring } from "./recurring"

let n = 0
const tx = (o: Partial<Txn>): Txn => ({
  transaction_id: `t${n++}`,
  account_id: "a",
  date: "2026-11-10",
  name: null,
  merchant_name: null,
  amount: 10,
  pfc_primary: "FOOD_AND_DRINK",
  pfc_detailed: null,
  pending: false,
  ...o,
})

describe("purchaseDate", () => {
  it("falls back to date when authorized_date is null or missing", () => {
    expect(purchaseDate({ date: "2026-11-10", authorized_date: null })).toBe("2026-11-10")
    expect(purchaseDate({ date: "2026-11-10" })).toBe("2026-11-10")
  })
  it("prefers authorized_date", () => {
    expect(purchaseDate({ date: "2026-11-10", authorized_date: "2026-11-07" })).toBe("2026-11-07")
  })
})

describe("purchase-date bucketing", () => {
  it("counts a Nov 30 authorization posted Dec 2 in November, not December", () => {
    const txs = [tx({ amount: 40, date: "2026-12-02", authorized_date: "2026-11-30" })]
    expect(actualByCategory(txs, "2026-11").food).toBe(40)
    expect(actualByCategory(txs, "2026-12").food).toBe(0)
  })
  it("keeps a deposit in its posted month even with an earlier authorized_date", () => {
    const dep = tx({ amount: -2000, pfc_primary: "INCOME", name: "Payroll", date: "2026-12-01", authorized_date: "2026-11-30" })
    expect(incomeTxns([dep], "2026-12")).toHaveLength(1)
    expect(incomeTxns([dep], "2026-11")).toHaveLength(0)
  })
  it("sameDaysCompare buckets by purchase date", () => {
    const today = new Date(2026, 11, 5) // Dec 5
    // Posted Dec 7 (past the day cap) but swiped Dec 3 -> counts this month to date.
    const txs = [tx({ amount: 25, date: "2026-12-07", authorized_date: "2026-12-03" })]
    expect(sameDaysCompare(txs, today, (t) => Number(t.amount)).thisMonth).toBe(25)
  })
  it("detectRecurring computes gaps from purchase dates", () => {
    // Posted dates are 28 and 31 days apart (monthly), purchase dates are 6 days apart (weekly).
    const mk = (date: string, authorized_date: string) => tx({ merchant_name: "Gym", amount: 20, date, authorized_date })
    const txs = [mk("2026-10-10", "2026-10-31"), mk("2026-11-10", "2026-11-06")]
    const r = detectRecurring(txs, undefined, new Date(2026, 10, 13))
    expect(r.recurring.map((g) => g.cadence)).not.toContain("monthly")
  })
})
