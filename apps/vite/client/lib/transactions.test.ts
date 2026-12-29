import { describe, expect, it } from "vitest"
import { actualByCategory, categoryOf, incomeTxns, isIncome, labelOf, monthPace, purchaseDate, type Txn } from "./transactions"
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

describe("label resolution", () => {
  const coffee = () => tx({ pfc_primary: "FOOD_AND_DRINK", pfc_detailed: "FOOD_AND_DRINK_COFFEE" })
  it("a per-transaction label override beats the Plaid label", () => {
    const t = coffee()
    expect(labelOf(t, { [t.transaction_id]: "groceries" })).toBe("groceries")
    expect(categoryOf(t, { [t.transaction_id]: "groceries" })).toBe("food")
  })
  it("a legacy band override keeps the Plaid label when it belongs to that band", () => {
    const t = coffee()
    expect(labelOf(t, { [t.transaction_id]: "food" })).toBe("coffee")
  })
  it("a legacy band override in another band resolves to that band's default label", () => {
    const t = coffee()
    expect(labelOf(t, { [t.transaction_id]: "health" })).toBe("personal_care")
    expect(categoryOf(t, { [t.transaction_id]: "health" })).toBe("health")
  })
  it("a credit-card payment is not spending even with no override", () => {
    const t = tx({ pfc_primary: "LOAN_PAYMENTS", pfc_detailed: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT" })
    expect(labelOf(t)).toBeNull()
    expect(categoryOf(t)).toBeNull()
  })
  it("sending money via Venmo is sent_to_people in the transfers band", () => {
    const t = tx({ pfc_primary: "TRANSFER_OUT", name: "VENMO PAYMENT" })
    expect(labelOf(t)).toBe("sent_to_people")
    expect(categoryOf(t)).toBe("transfers")
  })
  it("an unknown primary is unsorted in the buffer band", () => {
    const t = tx({ pfc_primary: "SOMETHING_NEW" })
    expect(labelOf(t)).toBe("unsorted")
    expect(categoryOf(t)).toBe("buffer")
  })
  it("income is not spending", () => {
    expect(labelOf(tx({ pfc_primary: "INCOME", amount: -100 }))).toBeNull()
  })
  it("an unrecognised stored override value is ignored rather than crashing", () => {
    const t = tx({ pfc_primary: "FOOD_AND_DRINK", pfc_detailed: "FOOD_AND_DRINK_COFFEE" })
    const bad = { [t.transaction_id]: "not-a-thing" } as never
    expect(labelOf(t, bad)).toBe("coffee")
    expect(categoryOf(t, bad)).toBe("food")
  })
  it("keeps the same bands as before for rent and utilities", () => {
    expect(categoryOf(tx({ pfc_primary: "RENT_AND_UTILITIES", pfc_detailed: "RENT_AND_UTILITIES_RENT" }))).toBe("fixed")
    expect(categoryOf(tx({ pfc_primary: "RENT_AND_UTILITIES", pfc_detailed: "RENT_AND_UTILITIES_WATER" }))).toBe("variable")
  })
})

describe("refunds and pace", () => {
  it("a shop refund reduces its category", () => {
    expect(actualByCategory([tx({ amount: 40 }), tx({ amount: -15 })], "2026-11").food).toBe(25)
  })
  it("projects rent once and everyday spend at its daily rate", () => {
    const rent = tx({ date: "2026-12-01", amount: 1850, pfc_primary: "RENT_AND_UTILITIES", pfc_detailed: "RENT_AND_UTILITIES_RENT" })
    for (const day of [1, 2, 10]) {
      const daily = Array.from({ length: day }, (_, i) => tx({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, amount: 25 }))
      expect(monthPace([rent, ...daily], {}, new Date(2026, 11, day)).projectedSpend).toBeCloseTo(2625, 6)
    }
  })
})

describe("isIncome", () => {
  const inflow = (name: string, pfc_primary = "TRANSFER_IN") => tx({ name, amount: -20, pfc_primary })
  it("counts money from a person", () => {
    expect(isIncome(inflow("Zelle from Bob"))).toBe(true)
    expect(isIncome(inflow("CASH APP*SAM"))).toBe(true)
  })
  it("does not count cash-outs to your own bank or PayPal shop refunds", () => {
    expect(isIncome(inflow("VENMO CASHOUT"))).toBe(false)
    expect(isIncome(inflow("Cash App Cash Out"))).toBe(false)
    expect(isIncome(inflow("PAYPAL INST TRANSFER"))).toBe(false)
    expect(isIncome(inflow("PAYPAL *STEAM GAMES", "ENTERTAINMENT"))).toBe(false)
  })
})
