import { describe, expect, it } from "vitest"
import { LABELS } from "./labels"
import { groupSummaries, placesIn, SPEND_GROUPS, spendMonths } from "./spendGroups"
import type { Txn } from "./transactions"

let n = 0
const tx = (date: string, amount: number, merchant: string, pfc_detailed: string): Txn =>
  ({ transaction_id: `t${n++}`, account_id: "a", date, amount, name: merchant, merchant_name: merchant, pfc_primary: pfc_detailed.startsWith("FOOD") ? "FOOD_AND_DRINK" : "GENERAL_MERCHANDISE", pfc_detailed, pending: false }) as Txn

const food = (date: string, amount: number, merchant = "Chipotle") => tx(date, amount, merchant, "FOOD_AND_DRINK_RESTAURANT")
const now = new Date(2026, 11, 15)
const eating = (txs: Txn[], month = "2026-12") => groupSummaries(txs, month, now).find((g) => g.id === "eating")!

describe("spendGroups", () => {
  it("puts every label in exactly one of eight groups", () => {
    const all = SPEND_GROUPS.flatMap((g) => [...g.labels]).sort()
    expect(SPEND_GROUPS).toHaveLength(8)
    expect(all).toEqual(LABELS.map((l) => l.id).sort())
  })

  it("compares the running month with the same days of last month", () => {
    const txs = [food("2026-11-01", 10), food("2026-11-25", 100), food("2026-12-02", 30)]
    expect(eating(txs)).toMatchObject({ total: 30, change: 20 })
  })

  it("compares a finished month with the whole month before", () => {
    const txs = [food("2026-10-01", 10), food("2026-10-28", 5), food("2026-11-25", 100)]
    expect(eating(txs, "2026-11").change).toBe(85)
  })

  it("gives no change when last month is only partly synced", () => {
    expect(eating([food("2026-11-09", 10), food("2026-12-02", 30)]).change).toBeNull()
  })

  it("lists synced months and groups purchases by place", () => {
    const txs = [food("2026-10-03", 5), food("2026-12-02", 8), food("2026-12-03", 9), food("2026-12-04", 40, "Taqueria")]
    expect(spendMonths(txs, now)).toEqual(["2026-10", "2026-11", "2026-12"])
    expect(placesIn(eating(txs).rows).map((p) => [p.name, p.total, p.rows.length])).toEqual([["Taqueria", 40, 1], ["Chipotle", 17, 2]])
  })

  it("takes shop refunds off totals and lists them", () => {
    const txs = [food("2026-12-02", 30), food("2026-12-05", -90, "Taqueria")]
    const g = eating(txs)
    expect(g.total).toBe(-60)
    expect(g.rows).toHaveLength(2)
    expect(placesIn(g.rows).map((p) => [p.name, p.total])).toEqual([["Chipotle", 30], ["Taqueria", -90]])
  })
})
