import { describe, expect, it } from "vitest"
import { cumulativeSpend, usualPace } from "./spendPace"
import type { Txn } from "./transactions"

let n = 0
const tx = (date: string, amount: number): Txn => ({
  transaction_id: `s${n++}`, account_id: "a", date, name: null, merchant_name: "Chipotle", amount,
  pfc_primary: "FOOD_AND_DRINK", pfc_detailed: "FOOD_AND_DRINK_RESTAURANT", pending: false,
})

describe("spendPace", () => {
  it("accumulates by purchase date through the cutoff day", () => {
    const txs = [tx("2026-12-02", 10), tx("2026-12-02", 5), tx("2026-12-04", 20), tx("2026-12-09", 99), tx("2026-11-30", 7)]
    expect(cumulativeSpend(txs, {}, 2026, 11, 5)).toEqual([0, 15, 15, 35, 35])
  })
  it("takes shop refunds off", () => {
    expect(cumulativeSpend([tx("2026-12-01", 50), tx("2026-12-02", -40)], {}, 2026, 11, 2)).toEqual([50, 10])
  })
  it("usual pace averages fully covered prior months and ends at their average total", () => {
    const txs = [tx("2026-09-01", 1), tx("2026-10-15", 300), tx("2026-11-15", 100), tx("2026-09-20", 200)]
    const p = usualPace(txs, {}, new Date(2026, 11, 21))!
    expect(p).toHaveLength(31)
    // Sep total 201, Oct 300, Nov 100 → average 200.33
    expect(p[30]).toBeCloseTo(200.33, 1)
    expect(p[0]).toBeLessThan(p[30])
  })
  it("skips months the history does not fully cover, and returns null with none", () => {
    const txs = [tx("2026-11-20", 100), tx("2026-12-01", 5)] // Nov starts before earliest txn
    expect(usualPace(txs, {}, new Date(2026, 11, 21))).toBeNull()
  })
})
