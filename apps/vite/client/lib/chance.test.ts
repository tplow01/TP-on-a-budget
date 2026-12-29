import { describe, expect, it } from "vitest"
import { chanceCards, chanceNow, rollChance, setChance, type ChanceCard } from "./chance"
import type { Txn } from "./transactions"
import { computeBudget, weeklyHistory, type WeeklyBudget } from "./weekly"

const NOW = new Date(2026, 11, 29, 12) // Tuesday; last week is Dec 20 to 26
let n = 0
const txn = (date: string, amount: number, over: Partial<Txn> = {}): Txn => {
  n++
  return { transaction_id: `c${n}`, account_id: "a", date, name: `Shop ${n}`, merchant_name: `Shop ${String.fromCharCode(65 + (n % 26))}${n}x`, amount, pfc_primary: "GENERAL_MERCHANDISE", pfc_detailed: "GENERAL_MERCHANDISE_OTHER_GENERAL_MERCHANDISE", pending: false, ...over }
}
const eat = (date: string, amount: number) => txn(date, amount, { pfc_primary: "FOOD_AND_DRINK", pfc_detailed: "FOOD_AND_DRINK_RESTAURANT" })
const budget = (over: Partial<WeeklyBudget> = {}): WeeklyBudget => ({ start: "2026-12-20", goals: [{ from: "2026-12-20", amount: 250 }], limits: {}, marks: [], locked: [], ...over })
const fed = () => txn("2026-12-28", 1)
const cards = (txs: Txn[], b = budget()) =>
  chanceCards({ budget: b, txs, overrides: {}, now: NOW, weeks: computeBudget(b, txs, {}, NOW).weeks, history: weeklyHistory(b, txs, {}, NOW) })
const card = (id: string, txs: Txn[], b?: WeeklyBudget) => cards(txs, b).find((c) => c.id === id)

describe("chance cards", () => {
  const three = () => [eat("2026-11-29", 56), eat("2026-12-07", 56), eat("2026-12-14", 56)]

  it("says nothing with nothing to say", () => {
    expect(cards([])).toEqual([])
  })

  it("notes the category well under its usual last week", () => {
    expect(card("less", [...three(), eat("2026-12-21", 38), fed()])).toEqual({
      id: "less", big: "$18 less", line: "You spent less than usual on eating out last week.", why: "You bought about as often as usual, so it was smaller purchases that did it.", sub: "$38 against a usual $56",
    })
  })

  it("needs $5 and 20% under, three weeks before, and a week the bank has finished", () => {
    expect(card("less", [...three(), eat("2026-12-21", 50), fed()])).toBeUndefined()
    const small = [eat("2026-11-29", 10), eat("2026-12-07", 10), eat("2026-12-14", 10), eat("2026-12-21", 6), fed()]
    expect(card("less", small)).toBeUndefined()
    expect(card("less", [...three().slice(1), eat("2026-12-21", 38), fed()])).toBeUndefined()
    expect(card("less", [...three(), eat("2026-12-21", 38)])).toBeUndefined()
  })

  it("names only the best category", () => {
    const shop = ["2026-11-29", "2026-12-07", "2026-12-14"].map((d) => txn(d, 100))
    expect(card("less", [...three(), ...shop, eat("2026-12-21", 38), fed()])?.line).toContain("shopping")
  })

  const comcast = (day = "01", months = ["10", "11", "12"]) =>
    months.map((m) => txn(`2026-${m}-${day}`, 80, { merchant_name: "Comcast", pfc_primary: "RENT_AND_UTILITIES", pfc_detailed: "RENT_AND_UTILITIES_INTERNET_AND_CABLE" }))

  it("notes a monthly bill due within 7 days", () => {
    expect(card("due", comcast())).toEqual({ id: "due", big: "$80", line: "Comcast is due Friday, Jan 1. It isn't part of your weekly budget.", why: "Over a year it comes to $960.", sub: "Based on past monthly charges" })
    expect(card("due", comcast("29", ["09", "10", "11"]))?.line).toContain("due Tuesday, Dec 29")
    expect(card("due", comcast("04", ["10", "11", "12"]))?.line).toContain("due Monday")
    expect(card("due", comcast("05"))).toBeUndefined()
  })

  it("does not call it outside the budget once it has been counted in", () => {
    const txs = comcast()
    const last = txs[2]
    const b = budget({ marks: [{ id: last.transaction_id, merchant: "Comcast", amount: 80, date: last.date, kind: "in" }] })
    expect(card("due", txs, b)?.line).toBe("Comcast is due Friday, Jan 1.")
  })

  const stop = (date: string, over: Partial<Txn> = {}) => txn(date, 6, { merchant_name: "Blue Bottle", ...over })

  it("names the shop visited most this month, from 3 visits", () => {
    const txs = [stop("2026-12-01"), stop("2026-12-09"), stop("2026-12-17"), stop("2026-12-23")]
    expect(card("shop", txs)).toEqual({ id: "shop", big: "$24", line: "You bought from Blue Bottle 4 times in December.", why: "It's the place you went back to most. About $6 a time, and 100% of what you spent outside bills.", sub: "As of Dec 29" })
    expect(card("shop", [stop("2026-11-30"), stop("2026-12-09"), stop("2026-12-17")])).toBeUndefined()
  })

  it("never counts transfers to people or refunds as visits", () => {
    const p2p = { merchant_name: "Sam", pfc_primary: "TRANSFER_OUT", pfc_detailed: "TRANSFER_OUT_ACCOUNT_TRANSFER", name: "Zelle to Sam" }
    expect(card("shop", ["01", "09", "17"].map((d) => stop(`2026-12-${d}`, p2p)))).toBeUndefined()
    expect(card("shop", ["01", "09", "17"].map((d) => stop(`2026-12-${d}`, { amount: -6 })))).toBeUndefined()
  })

  const weeksAgo = (back: number, dow = 2) => { const d = new Date(2026, 11, 20 - 7 * (back - 1) + dow, 12); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` }
  const eight = [8, 7, 6, 5, 4, 3, 2, 1]
  const edge = () => txn("2026-10-20", 1)

  it("says whether fewer or smaller purchases brought a category down", () => {
    const often = ["2026-11-29", "2026-12-07", "2026-12-14"].flatMap((d) => [eat(d, 20), eat(d, 20), eat(d, 20)])
    expect(card("less", [...often, eat("2026-12-21", 20), fed()])?.why).toContain("bought once instead of your usual 3")
    expect(card("less", [...often, fed()])?.why).toBe("You didn't buy anything there, against a usual $60.")
  })

  it("notes a category that has moved over two months, but not one big purchase", () => {
    const up = eight.map((w) => eat(weeksAgo(w), w > 4 ? 30 : 50))
    expect(card("shift", [edge(), ...up, fed()])).toMatchObject({
      big: "+$20", line: "Your weekly eating out spending has gone up.", why: "It averaged $50 a week lately, and $30 the month before. Over a year that's about $1,040 more.",
    })
    expect(card("shift", [edge(), ...eight.map((w) => eat(weeksAgo(w), w > 4 ? 50 : 30)), fed()])).toMatchObject({ big: "−$20" })
    expect(card("shift", [edge(), ...eight.map((w) => eat(weeksAgo(w), w === 2 ? 200 : 30)), fed()])).toBeUndefined()
    expect(card("shift", [edge(), eat(weeksAgo(6), 80), fed()])).toBeUndefined()
    expect(card("shift", [...up.slice(1), fed()])).toBeUndefined()
  })

  it("names the dearest day of the week when it is a habit", () => {
    const habit = eight.flatMap((w) => [eat(weeksAgo(w, 6), 60), eat(weeksAgo(w, 2), 40)])
    expect(card("day", [edge(), ...habit, fed()])).toMatchObject({
      big: "$60", line: "Saturday is your most expensive day.", why: "That's your average Saturday. Other days average $7, so 60% of your spending lands on that one day.",
    })
    expect(card("day", [edge(), ...eight.map((w) => eat(weeksAgo(w, w % 7), 40)), eat(weeksAgo(2, 6), 500), fed()])).toBeUndefined()
  })

  it("adds up small purchases over the last 4 weeks", () => {
    const small = [1, 2, 3, 4].flatMap((w) => [eat(weeksAgo(w, 1), 5), eat(weeksAgo(w, 3), 5)])
    const big = eat(weeksAgo(2), 60)
    expect(card("small", [edge(), ...small, big, fed()])).toMatchObject({
      big: "$40", line: "That's what 8 purchases under $10 added up to.", why: "They averaged $5 each, and made up 89% of your purchases but 40% of the money.",
    })
    expect(card("small", [edge(), ...small.slice(1), big, fed()])).toBeUndefined()
  })

  it("leaves parked purchases out of every figure", () => {
    const txs = [stop("2026-12-01"), stop("2026-12-09"), stop("2026-12-17")]
    const b = budget({ marks: [{ id: txs[0].transaction_id, merchant: "Blue Bottle", amount: 6, date: "2026-12-01", kind: "out" }] })
    expect(card("shop", txs)).toBeDefined()
    expect(card("shop", txs, b)).toBeUndefined()
  })

  it("notes the lowest of at least 4 full weeks, above zero", () => {
    const weeks = [...three(), eat("2026-12-21", 38), fed()]
    expect(card("lowest", weeks)).toEqual({ id: "lowest", big: "$38", line: "Last week was your lowest of the past 4 weeks.", why: "You usually spend about $56. The biggest drop was eating out, down $18.", sub: "Not counting bills" })
    expect(card("lowest", weeks.slice(1))).toBeUndefined()
    expect(card("lowest", [...three(), fed()])).toBeUndefined()
    expect(card("lowest", [...three(), eat("2026-12-21", 56), fed()])).toBeUndefined()
    expect(card("lowest", [...three(), eat("2026-12-21", 38)])).toBeUndefined()
  })

  it("notes a hotel and a category one house short of it", () => {
    const b = budget({ limits: { eating: 50, fun: 20, health: 20 }, limitLog: [{ from: "2026-12-27", limits: { eating: 50, fun: 20, health: 20 } }], houses: { through: "2026-12-26", count: { eating: 4, fun: 5, health: 3 } } })
    expect(card("near", [fed()], b)).toMatchObject({ big: "4 houses", line: "Eating out is one house away from a hotel." })
    expect(card("hotel", [fed()], b)).toMatchObject({ big: "Hotel", line: "You have a hotel on fun." })
    // Already over this week, so this week can't earn it.
    expect(card("near", [fed(), eat("2026-12-28", 70)], b)).toBeUndefined()
  })
})

describe("the draw", () => {
  const three = ["a", "b", "c"].map((id) => ({ id, why: "w" }) as ChanceCard)
  const dice = (...faces: number[]) => () => (faces.shift()! - 1) / 6

  it("rolls two fair dice and picks by their sum", () => {
    expect(rollChance(three, dice(3, 4))).toEqual({ card: three[1], dice: [3, 4] })
    expect(rollChance(three, () => 0.999999)?.dice).toEqual([6, 6])
    expect(rollChance([], dice(1, 1))).toBeNull()
  })

  it("keeps the first draw of the week, even replayed over another device's", () => {
    const first = rollChance(three, dice(1, 1))!
    const b = setChance(budget(), NOW, first)
    expect(b.chance).toEqual({ week: "2026-12-27", ...first })
    expect(setChance(b, NOW, rollChance(three, dice(1, 2))!)).toBe(b)
    expect(chanceNow(b, NOW)).toBe(b.chance)
    const next = new Date(2027, 0, 5, 12)
    expect(chanceNow(b, next)).toBeNull()
    const newer = setChance(b, next, first)
    expect(setChance(newer, NOW, first)).toBe(newer)
    expect(chanceNow(budget(), NOW)).toBeNull()
  })

  it("lets a card from before the insights be drawn again", () => {
    const old = budget({ chance: { week: "2026-12-27", card: { id: "a", big: "", line: "", sub: "" } as ChanceCard, dice: [1, 1] } })
    expect(chanceNow(old, NOW)).toBeNull()
    expect(setChance(old, NOW, rollChance(three, dice(1, 2))!).chance?.dice).toEqual([1, 2])
  })
})
