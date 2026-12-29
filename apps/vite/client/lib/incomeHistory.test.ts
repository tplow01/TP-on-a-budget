import { describe, expect, it } from "vitest"
import { incomeChange, incomeMonths } from "./incomeHistory"
import type { Txn } from "./transactions"

const pay = (date: string, amount: number): Txn => ({
  transaction_id: date,
  account_id: "a",
  date,
  name: "Acme",
  merchant_name: "Acme",
  amount: -amount,
  pfc_primary: "INCOME",
  pfc_detailed: null,
  pending: false,
})
const now = new Date(2026, 11, 14)
const txs = [pay("2026-10-15", 900), pay("2026-11-13", 1000), pay("2026-11-27", 1000), pay("2026-12-11", 1500)]

describe("income history", () => {
  it("lists only synced months and flags the partial first one", () => {
    expect(incomeMonths(txs, now).map((m) => [m.month, m.total, m.full])).toEqual([
      ["2026-10", 900, false],
      ["2026-11", 2000, true],
      ["2026-12", 1500, true],
    ])
  })
  it("compares the current month with the same days of last month", () => {
    expect(incomeChange(txs, incomeMonths(txs, now), "2026-12", now)).toBe(500)
  })
  it("does not compare against a partly synced month", () => {
    expect(incomeChange(txs, incomeMonths(txs, now), "2026-11", now)).toBeNull()
  })
})
