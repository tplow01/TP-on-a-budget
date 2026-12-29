import { describe, expect, it } from "vitest"
import { isRuleable, withRules } from "./rules"
import { labelOf, type Txn } from "./transactions"

let n = 0
const tx = (o: Partial<Txn>): Txn => ({
  transaction_id: `r${n++}`,
  account_id: "a",
  date: "2026-11-10",
  name: null,
  merchant_name: null,
  amount: 6,
  pfc_primary: "FOOD_AND_DRINK",
  pfc_detailed: "FOOD_AND_DRINK_RESTAURANT",
  pending: false,
  ...o,
})

describe("withRules", () => {
  it("applies a rule to every transaction from that merchant, including older ones", () => {
    const a = tx({ merchant_name: "Blue Bottle", date: "2026-09-01" })
    const b = tx({ merchant_name: "Blue Bottle", date: "2026-11-09" })
    const other = tx({ merchant_name: "Chipotle" })
    const eff = withRules([a, b, other], {}, { "Blue Bottle": "coffee" })
    expect(labelOf(a, eff)).toBe("coffee")
    expect(labelOf(b, eff)).toBe("coffee")
    expect(labelOf(other, eff)).toBe("eating_out")
  })
  it("a per-transaction override beats the rule", () => {
    const a = tx({ merchant_name: "Blue Bottle" })
    const eff = withRules([a], { [a.transaction_id]: "groceries" }, { "Blue Bottle": "coffee" })
    expect(labelOf(a, eff)).toBe("groceries")
  })
  it("peer-app transactions never receive a rule", () => {
    const v = tx({ pfc_primary: "TRANSFER_OUT", pfc_detailed: null, name: "VENMO PAYMENT 1234", merchant_name: "Venmo" })
    const eff = withRules([v], {}, { Venmo: "coffee" })
    expect(eff[v.transaction_id]).toBeUndefined()
    expect(labelOf(v, eff)).toBe("sent_to_people")
  })
  it("a shop paid with PayPal can carry a rule", () => {
    const s = tx({ name: "PAYPAL *BLUE BOTTLE" })
    expect(labelOf(s, withRules([s], {}, { "Blue Bottle": "coffee" }))).toBe("coffee")
  })
  it("the nameless key Unknown is never ruleable or applied", () => {
    expect(isRuleable("Unknown")).toBe(false)
    expect(isRuleable("Venmo")).toBe(false)
    expect(isRuleable("Zelle")).toBe(false)
    expect(isRuleable("Blue Bottle")).toBe(true)
    const nameless = tx({})
    expect(withRules([nameless], {}, { Unknown: "coffee" })[nameless.transaction_id]).toBeUndefined()
  })
  it("no rule leaves the Plaid label in place", () => {
    const a = tx({ merchant_name: "Chipotle" })
    expect(labelOf(a, withRules([a], {}, {}))).toBe("eating_out")
  })
})
