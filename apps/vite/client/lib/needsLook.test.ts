import { describe, expect, it } from "vitest"
import { needsALook } from "./needsLook"
import type { Txn } from "./transactions"

let n = 0
const tx = (o: Partial<Txn>): Txn => ({
  transaction_id: `n${n++}`,
  account_id: "a",
  date: "2026-12-10",
  name: null,
  merchant_name: "Somewhere",
  amount: 20,
  pfc_primary: "FOOD_AND_DRINK",
  pfc_detailed: "FOOD_AND_DRINK_RESTAURANT",
  pending: false,
  pfc_confidence: "HIGH",
  ...o,
})
const NOW = new Date(2026, 11, 15)
const unsorted = { pfc_primary: "OTHER", pfc_detailed: null }

describe("needsALook", () => {
  it("includes unsorted, low-confidence and peer payments", () => {
    const a = tx(unsorted)
    const b = tx({ pfc_confidence: "LOW" })
    const c = tx({ pfc_primary: "TRANSFER_OUT", pfc_detailed: null, name: "VENMO PAYMENT" })
    const fine = tx({})
    const out = needsALook([a, b, c, fine], {}, NOW)
    expect(out.map((t) => t.transaction_id).sort()).toEqual([a, b, c].map((t) => t.transaction_id).sort())
  })
  it("excludes a transaction already in overrides (per-transaction or merchant rule)", () => {
    const a = tx(unsorted)
    expect(needsALook([a], { [a.transaction_id]: "coffee" }, NOW)).toEqual([])
  })
  it("excludes refunds and credit-card payments", () => {
    const refund = tx({ ...unsorted, amount: -12 })
    const card = tx({ pfc_primary: "LOAN_PAYMENTS", pfc_detailed: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT", pfc_confidence: "LOW", amount: 300 })
    expect(needsALook([refund, card], {}, NOW)).toEqual([])
  })
  it("excludes anything older than 30 days by purchase date", () => {
    const old = tx({ ...unsorted, date: "2026-12-12", authorized_date: "2026-11-01" })
    const recent = tx({ ...unsorted, date: "2026-11-20" })
    expect(needsALook([old, recent], {}, NOW)).toEqual([recent])
  })
  it("caps at five and sorts by amount descending", () => {
    const txs = [10, 70, 30, 60, 20, 50, 40].map((amount) => tx({ ...unsorted, amount }))
    expect(needsALook(txs, {}, NOW).map((t) => Number(t.amount))).toEqual([70, 60, 50, 40, 30])
  })
})
