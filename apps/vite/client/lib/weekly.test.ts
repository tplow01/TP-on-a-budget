import { describe, expect, it } from "vitest"
import { average, canUnpark, computeBudget, goalAdvice, goalFor, houseCounts, lastSynced, lockWeeks, parkedPurchases, plannedGoal, resetBudget, setGoal, setLimit, setMark, startHouses, startBudget, suggestGoal, weeklyHistory, weekPace, weekStartOf, type HistoryWeek, type Week, type WeeklyBudget } from "./weekly"
import type { Txn } from "./transactions"

const NOW = new Date(2026, 11, 29, 12) // Tuesday; this week starts Sun Dec 27
let n = 0
const txn = (date: string, amount: number, over: Partial<Txn> = {}): Txn => {
  n++
  return { transaction_id: `t${n}`, account_id: "a", date, name: `Shop ${n}`, merchant_name: `Shop ${String.fromCharCode(65 + (n % 26))}${n}x`, amount, pfc_primary: "GENERAL_MERCHANDISE", pfc_detailed: "GENERAL_MERCHANDISE_OTHER_GENERAL_MERCHANDISE", pending: false, ...over }
}
const budget = (start: string, over: Partial<WeeklyBudget> = {}): WeeklyBudget => ({ start, goals: [{ from: start, amount: 250 }], limits: {}, marks: [], locked: [], ...over })
/** An old purchase, so history reaches back before every week under test. */
const old = () => txn("2026-10-01", 1)

describe("weekly budget", () => {
  it("starts weeks on Sunday", () => {
    expect(weekStartOf(NOW)).toBe("2026-12-27")
    expect(weekStartOf(new Date(2026, 11, 27))).toBe("2026-12-27")
    expect(weekStartOf(new Date(2027, 0, 2))).toBe("2026-12-27")
  })

  it("carries overspend and saves underspend, as in the design table", () => {
    const txs = [old(), txn("2026-12-14", 210), txn("2026-12-21", 290), txn("2026-12-28", 195)]
    const { weeks } = computeBudget(budget("2026-12-13"), txs, {}, NOW)
    expect(weeks.map((w) => w.available)).toEqual([250, 250, 210])
    expect(weeks.map((w) => w.pot)).toEqual([40, 40, 55])
    expect(computeBudget(budget("2026-12-13"), txs, {}, NOW).saved).toBe(40)
  })

  it("excludes bills and monthly repeats but counts a weekly repeat", () => {
    const rent = txn("2026-12-28", 900, { pfc_primary: "RENT_AND_UTILITIES", pfc_detailed: "RENT_AND_UTILITIES_RENT" })
    const gym = ["2026-10-28", "2026-11-28", "2026-12-28"].map((d) => txn(d, 30, { merchant_name: "Monthly Club" }))
    const coffee = ["2026-12-14", "2026-12-21", "2026-12-28"].map((d) => txn(d, 5, { merchant_name: "Weekly Coffee" }))
    const { current } = computeBudget(budget("2026-12-27"), [old(), rent, ...gym, ...coffee], {}, NOW)
    expect(current.spent).toBe(5)
  })

  it("leaving out keeps the pot; paying from savings draws it", () => {
    const save = txn("2026-12-21", 150) // 100 saved last week
    const a = txn("2026-12-28", 30)
    const b = txn("2026-12-28", 40)
    let bud = budget("2026-12-20")
    bud = setMark(setMark(bud, [a, b], a, "out"), [a, b], b, "saved")
    const r = computeBudget(bud, [old(), save, a, b], {}, NOW)
    expect(r.current.spent).toBe(0)
    expect(r.saved).toBe(60)
    const undone = computeBudget(setMark(bud, [a, b], b, null), [old(), save, a, b], {}, NOW)
    expect([undone.current.spent, undone.saved]).toEqual([40, 100])
  })

  it("pays what the pot can and counts the rest", () => {
    const save = txn("2026-12-21", 210)
    const big = txn("2026-12-28", 100)
    const r = computeBudget(setMark(budget("2026-12-20"), [big], big, "saved"), [old(), save, big], {}, NOW)
    expect([r.current.drawn, r.current.spent, r.saved]).toEqual([40, 60, 0])
  })

  it("keeps a mark when a pending purchase posts under a new id", () => {
    const pending = txn("2026-12-28", 30, { merchant_name: "Cafe", pending: true })
    const posted = { ...pending, transaction_id: "posted-id", pending: false, date: "2026-12-29", authorized_date: "2026-12-28" }
    const r = computeBudget(setMark(budget("2026-12-27"), [pending], pending, "out"), [old(), posted], {}, NOW)
    expect(r.current.spent).toBe(0)
  })

  it("pays back a big week a quarter of the goal at a time", () => {
    const txs = [old(), txn("2026-12-14", 600), txn("2026-12-28", 10)]
    const { weeks, current } = computeBudget(budget("2026-12-13"), txs, {}, NOW)
    expect(weeks.map((w) => w.available)).toEqual([250, 187.5, 187.5])
    expect(weeks.map((w) => w.carried)).toEqual([350, 100, 0])
    expect([current.result, current.added]).toEqual([177.5, 140])
  })

  it("starts a goal increase next week", () => {
    const b = setGoal(budget("2026-12-20"), 300, NOW)
    expect(computeBudget(b, [old()], {}, NOW).weeks.map((w) => w.goal)).toEqual([250, 250])
    expect([goalFor(b, "2027-01-03"), plannedGoal(b, NOW)]).toEqual([300, 300])
  })

  it("locks nothing without data or a sync time", () => {
    const b = budget("2026-12-06")
    expect(lockWeeks(b, [], {}, "2026-12-29", NOW)).toBe(b)
    expect(lockWeeks(b, [old()], {}, null, NOW)).toBe(b)
  })

  it("locks only weeks older than last week that the bank has synced past", () => {
    const b = budget("2026-12-06")
    expect(lockWeeks(b, [old(), txn("2026-12-28", 1)], {}, "2026-12-29", NOW).locked.map((w) => w.week)).toEqual(["2026-12-06", "2026-12-13"])
    expect(lockWeeks(b, [old(), txn("2026-12-28", 1)], {}, "2026-12-15", NOW).locked.map((w) => w.week)).toEqual(["2026-12-06"])
  })

  it("does not recalculate a locked week", () => {
    const b = lockWeeks(budget("2026-12-13"), [old(), txn("2026-12-14", 200), txn("2026-12-28", 1)], {}, "2026-12-29", NOW)
    const { weeks } = computeBudget(b, [old(), txn("2026-12-14", 999)], {}, NOW)
    expect(weeks[0]).toMatchObject({ spent: 200, pot: 50, locked: true })
  })

  it("skips weeks before the synced history", () => {
    const { weeks } = computeBudget(budget("2026-12-06"), [txn("2026-12-18", 10)], {}, NOW)
    expect(weeks.map((w) => w.week)).toEqual(["2026-12-20", "2026-12-27"])
  })

  it("gives no average under two full weeks, and rounds the suggestion to $10", () => {
    expect(average([40])).toBeNull()
    expect(suggestGoal(weeklyHistory(null, [txn("2026-12-19", 80)], {}, NOW))).toBeNull()
    const two = weeklyHistory(null, [txn("2026-12-13", 84), txn("2026-12-21", 62)], {}, NOW)
    expect(two.map((w) => w.total)).toEqual([84, 62])
    expect(suggestGoal(two)).toBe(70)
  })

  it("starts a budget in the current week", () => {
    expect(startBudget(200, {}, NOW)).toMatchObject({ start: "2026-12-27", goals: [{ from: "2026-12-27", amount: 200 }] })
  })

  it("locks nothing while balances refresh but no transactions arrive", () => {
    const b = budget("2026-12-06")
    expect(lockWeeks(b, [old(), txn("2026-12-05", 10)], {}, "2026-12-29", NOW)).toBe(b)
  })

  it("takes the oldest bank's refresh, and nothing when a bank's sync failed since", () => {
    const accounts = [
      { item_id: "x", updated_at: "2026-12-20T10:00:00Z" },
      { item_id: "x", updated_at: "2026-12-28T10:00:00Z" },
      { item_id: "y", updated_at: "2026-12-27T10:00:00Z" },
    ]
    expect(lastSynced(accounts, [{ item_id: "x", created_at: "2026-12-21T10:00:00Z" }])).toBe("2026-12-27T10:00:00Z")
    expect(lastSynced(accounts, [{ item_id: "y", created_at: "2026-12-28T10:00:00Z" }])).toBeNull()
    expect(lastSynced([], [])).toBeNull()
  })

  it("keeps a mark when the posted amount changes", () => {
    const pending = txn("2026-12-27", 40, { merchant_name: "Bistro", pending: true })
    const b = setMark(budget("2026-12-27"), [pending], pending, "out")
    const posted = { ...pending, transaction_id: "p", amount: 48, date: "2026-12-29" }
    expect(computeBudget(b, [old(), posted], {}, NOW).current.spent).toBe(0)
    expect(computeBudget(b, [old(), { ...posted, amount: 90 }], {}, NOW).current.spent).toBe(90)
  })

  it("marks two identical purchases separately", () => {
    const a = txn("2026-12-28", 4.4, { merchant_name: "Muni" })
    const c = { ...a, transaction_id: "twin" }
    const b = setMark(setMark(budget("2026-12-27"), [a, c], a, "out"), [a, c], c, "out")
    expect(b.marks).toHaveLength(2)
    expect(computeBudget(b, [old(), a, c], {}, NOW).current.spent).toBe(0)
  })

  it("lists bills apart and counts one when asked", () => {
    const rent = txn("2026-12-28", 900, { pfc_primary: "RENT_AND_UTILITIES", pfc_detailed: "RENT_AND_UTILITIES_RENT" })
    const before = computeBudget(budget("2026-12-27"), [old(), rent], {}, NOW).current
    expect([before.spent, before.bills.length]).toEqual([0, 1])
    const after = computeBudget(setMark(budget("2026-12-27"), [rent], rent, "in"), [old(), rent], {}, NOW).current
    expect([after.spent, after.bills.length]).toEqual([900, 0])
  })

  it("counts two different dinners a month apart", () => {
    const txs = [old(), txn("2026-11-28", 180, { merchant_name: "Nopa" }), txn("2026-12-28", 190, { merchant_name: "Nopa" })]
    expect(computeBudget(budget("2026-12-27"), txs, {}, NOW).current.spent).toBe(190)
  })

  it("takes a refund off the week it arrives in, once per purchase price", () => {
    const buy = txn("2026-12-21", 50, { merchant_name: "Gap" })
    const spend = txn("2026-12-28", 80, { merchant_name: "Other" })
    const back = txn("2026-12-28", -30, { merchant_name: "Gap" })
    const again = txn("2026-12-28", -30, { merchant_name: "Gap" })
    const r = computeBudget(budget("2026-12-20"), [old(), buy, spend, back, again], {}, NOW)
    expect([r.current.spent, r.groupSpent.shopping]).toEqual([50, 50])
    expect(r.current.rows.map((x) => x.counted).sort()).toEqual([-30, 80])
  })

  it("ignores a refund with no counted purchase behind it", () => {
    const buy = txn("2026-12-21", 50, { merchant_name: "Gap" })
    const back = txn("2026-12-28", -30, { merchant_name: "Gap" })
    const spent = (b: WeeklyBudget, txs: Txn[]) => computeBudget(b, txs, {}, NOW).current.spent
    expect(spent(budget("2026-12-20"), [old(), back])).toBe(0)
    expect(spent(setMark(budget("2026-12-20"), [buy], buy, "out"), [old(), buy, back])).toBe(0)
    expect(spent(budget("2026-12-27"), [old(), buy, back])).toBe(0)
  })

  it("nets refunds in the averages", () => {
    const h = weeklyHistory(null, [old(), txn("2026-12-21", 50), txn("2026-12-22", -20)], {}, NOW)
    expect([h[h.length - 1].total, h[h.length - 1].byGroup.shopping]).toEqual([30, 30])
  })

  it("never takes more than a quarter of the goal back", () => {
    const b = budget("2026-12-20", { goals: [{ from: "2026-12-20", amount: 150 }] })
    expect(computeBudget(b, [old(), txn("2026-12-21", 700)], {}, NOW).current).toMatchObject({ available: 112.5, owedIn: 37.5, later: 512.5 })
  })

  it("shortens the first week to the days left", () => {
    const b = startBudget(210, {}, NOW)
    expect(b.startDay).toBe("2026-12-29")
    const { current } = computeBudget(b, [old(), txn("2026-12-28", 40), txn("2026-12-29", 7)], {}, NOW)
    expect([current.available, current.spent]).toEqual([150, 7])
  })
})

it("saves nothing for a finished week the bank's purchases haven't reached", () => {
  const b: WeeklyBudget = { start: "2026-12-06", goals: [{ from: "2026-12-06", amount: 200 }], limits: {}, marks: [], locked: [] }
  const old = { transaction_id: "z", account_id: "a", date: "2026-11-30", name: "Cafe", merchant_name: "Cafe", amount: 5, pfc_primary: "FOOD_AND_DRINK", pfc_detailed: null, pending: false }
  const r = computeBudget(b, [old], {}, new Date(2026, 11, 29, 12))
  expect(r.saved).toBe(0)
  expect(r.weeks[0].waiting).toBe(true)
})

describe("goal changes", () => {
  const goals = (b: WeeklyBudget) => [goalFor(b, "2026-12-27"), plannedGoal(b, NOW)]
  const steps = (b: WeeklyBudget, amounts: number[]) => amounts.reduce((x, a) => setGoal(x, a, NOW), b)

  it("applies a decrease now and remembers where the week began", () => {
    const b = setGoal(budget("2026-12-20"), 200, NOW)
    expect(goals(b)).toEqual([200, 200])
    expect(b.goals[b.goals.length - 1]).toEqual({ from: "2026-12-27", amount: 200, was: 250 })
    expect(goalFor(b, "2026-12-20")).toBe(250)
  })

  it("lets a lowered goal go straight back up, but no higher", () => {
    const low = setGoal(budget("2026-12-20"), 200, NOW)
    const back = setGoal(low, 250, NOW)
    expect(goals(back)).toEqual([250, 250])
    expect(back.goals[back.goals.length - 1]).not.toHaveProperty("was")
    expect(goals(setGoal(low, 280, NOW))).toEqual([250, 280])
  })

  it("does the same in the first week", () => {
    const low = setGoal(budget("2026-12-27"), 200, NOW)
    expect(low.goals).toEqual([{ from: "2026-12-27", amount: 200, was: 250 }])
    expect(setGoal(low, 250, NOW).goals).toEqual([{ from: "2026-12-27", amount: 250 }])
    expect(goals(setGoal(low, 300, NOW))).toEqual([250, 300])
  })

  it("drops a pending increase when lowered", () => {
    expect(goals(steps(budget("2026-12-20"), [300, 240]))).toEqual([240, 240])
    expect(steps(budget("2026-12-20"), [300, 250]).goals.map((g) => g.from)).toEqual(["2026-12-20", "2026-12-27"])
  })

  it("gives the same result by steps as directly, without growing", () => {
    for (const start of ["2026-12-20", "2026-12-27"]) {
      const b = budget(start)
      expect(steps(b, [260, 270, 280, 290, 300, 290, 280, 270]).goals).toEqual(setGoal(b, 270, NOW).goals)
      expect(steps(b, [240, 230, 220, 230]).goals).toEqual(setGoal(b, 230, NOW).goals)
    }
  })

  it("starts from a pending increase once its week arrives", () => {
    const later = new Date(2027, 0, 5, 12)
    const b = setGoal(setGoal(budget("2026-12-20"), 300, NOW), 280, later)
    expect([goalFor(b, "2026-12-27"), goalFor(b, "2027-01-03"), plannedGoal(b, later)]).toEqual([250, 280, 280])
    expect(b.goals.map((g) => g.from)).toEqual(["2026-12-20", "2026-12-27", "2027-01-03"])
  })

  it("keeps an over week over after raising the goal", () => {
    const txs = [old(), txn("2026-12-28", 300)]
    const { current } = computeBudget(setGoal(budget("2026-12-27"), 400, NOW), txs, {}, NOW)
    expect([current.result, current.carried]).toEqual([-50, 50])
  })

  it("leaves locked weeks alone", () => {
    const txs = [old(), txn("2026-12-14", 200), txn("2026-12-28", 1)]
    const locked = lockWeeks(budget("2026-12-13"), txs, {}, "2026-12-29", NOW)
    const b = setGoal(setGoal(locked, 100, NOW), 500, NOW)
    expect(b.locked).toBe(locked.locked)
    expect(computeBudget(b, txs, {}, NOW).weeks[0]).toMatchObject({ goal: 250, spent: 200, locked: true })
  })

  it("owes what was left for later plus this week's overspend", () => {
    const { current } = computeBudget(budget("2026-12-20"), [old(), txn("2026-12-21", 600), txn("2026-12-28", 200)], {}, NOW)
    expect([current.later, current.result, current.carried]).toEqual([287.5, -12.5, 300])
  })
})

describe("pace", () => {
  const week = (spent: number, available = 210) => ({ week: "2026-12-27", spent, available }) as Week
  const day = (d: number) => new Date(2026, 11, d, 12)

  it("counts today as gone", () => {
    expect(weekPace(week(0), NOW).elapsed).toBeCloseTo(3 / 7)
    expect(weekPace(week(0), new Date(2027, 0, 2, 12)).elapsed).toBe(1)
  })

  it("is ahead only when spending runs well past the days gone", () => {
    expect(weekPace(week(130), NOW).ahead).toBe(true)
    expect(weekPace(week(115), NOW).ahead).toBe(false)
  })

  it("says nothing when over, with nothing available, on the first day or the last", () => {
    expect(weekPace(week(220), NOW).ahead).toBe(false)
    expect(weekPace(week(0, 0), NOW).ahead).toBe(false)
    expect(weekPace(week(0, -20), NOW).ahead).toBe(false)
    expect(weekPace(week(200), day(27)).ahead).toBe(false)
    expect(weekPace(week(210), new Date(2027, 0, 2, 12)).ahead).toBe(false)
  })

  it("uses only the days left in a first week", () => {
    expect(weekPace(week(200), NOW, "2026-12-29")).toEqual({ elapsed: 1 / 5, ahead: false })
    expect(weekPace(week(130), day(30), "2026-12-29")).toEqual({ elapsed: 2 / 5, ahead: true })
    expect(weekPace(week(0), NOW, "2026-12-15").elapsed).toBeCloseTo(3 / 7)
  })
})

describe("goal advice", () => {
  const past = (week: string, spent: number, over: Partial<Week> = {}) => ({ week, spent, goal: 250, available: 250, waiting: false, ...over }) as Week
  const history = [300, 320].map((total) => ({ total }) as HistoryWeek)
  const four = (spent: number[]) => ["2026-11-29", "2026-12-06", "2026-12-13", "2026-12-20"].map((w, i) => past(w, spent[i]))
  const advice = (weeks: Week[], b = budget("2026-11-29"), h = history) => goalAdvice(b, weeks, h, NOW)

  it("suggests the average after 3 of the last 4 weeks went over", () => {
    expect(advice(four([300, 200, 300, 300]))).toBe(310)
    expect(advice(four([300, 200, 200, 300]))).toBeNull()
    expect(advice([past("2026-11-22", 900), ...four([200, 200, 300, 300])])).toBeNull()
  })

  it("needs three finished weeks, not counting this one or a waiting one", () => {
    const two = [past("2026-12-06", 300), past("2026-12-13", 300)]
    expect(advice([...two, past("2026-12-27", 900)])).toBeNull()
    expect(advice([...two, past("2026-12-20", 900, { waiting: true })])).toBeNull()
    expect(advice([...two, past("2026-12-20", 300)])).toBe(310)
  })

  it("ignores weeks over only because of payback", () => {
    expect(advice(four([240, 240, 240, 240]).map((w) => ({ ...w, available: 200 })))).toBeNull()
  })

  it("says nothing without a suggestion above the planned goal", () => {
    const weeks = four([300, 300, 300, 300])
    expect(advice(weeks, setGoal(budget("2026-11-29"), 310, NOW))).toBeNull()
    expect(advice(weeks, budget("2026-11-29"), [])).toBeNull()
  })
})

describe("start over", () => {
  it("keeps this week's goal, limits, marks but savings, and a pending increase", () => {
    const a = txn("2026-12-28", 10)
    const c = txn("2026-12-28", 20)
    let b = budget("2026-12-13", { limits: { shopping: 50 } })
    b = setMark(setMark(b, [a, c], a, "out"), [a, c], c, "saved")
    const r = resetBudget(setGoal(b, 300, NOW), NOW)
    expect(r).toMatchObject({ start: "2026-12-27", startDay: "2026-12-29", limits: { shopping: 50 }, locked: [] })
    expect(r.marks.map((m) => m.kind)).toEqual(["out"])
    expect(r.goals).toEqual([{ from: "2026-12-27", amount: 250 }, { from: "2027-01-03", amount: 300 }])
  })

  it("keeps a lowered goal and adds nothing pending", () => {
    expect(resetBudget(setGoal(budget("2026-12-13"), 200, NOW), NOW).goals).toEqual([{ from: "2026-12-27", amount: 200 }])
  })
})

describe("houses", () => {
  const limits = { shopping: 50 }
  const logged = (start: string, over: Partial<WeeklyBudget> = {}) => budget(start, { limits, limitLog: [{ from: start, limits }], ...over })
  const count = (b: WeeklyBudget, txs: Txn[], now = NOW) => houseCounts(b, computeBudget(b, txs, {}, now).weeks).shopping
  // Under, over, nothing spent; then this week.
  const txs = [old(), txn("2026-12-07", 10), txn("2026-12-14", 60), txn("2026-12-28", 1)]

  it("adds one for a week within the limit and takes one for a week over, empty weeks counting as under", () => {
    expect(count(logged("2026-12-06"), txs)).toBe(1)
    expect(count(logged("2026-12-06"), [old(), txn("2026-12-07", 50), txn("2026-12-28", 1)])).toBe(3)
  })

  it("stays between 0 and 5, and never counts this week", () => {
    expect(count(logged("2026-10-25"), [old(), txn("2026-12-28", 999)])).toBe(5)
    expect(count(logged("2026-12-20"), [old(), txn("2026-12-21", 99), txn("2026-12-28", 1)])).toBe(0)
    expect(count(logged("2026-12-27"), [old(), txn("2026-12-28", 1)])).toBe(0)
  })

  it("counts a waiting week for nothing until the bank catches up", () => {
    const early = [old(), txn("2026-12-22", 1)]
    expect(count(logged("2026-12-06"), early)).toBe(2)
    expect(count(logged("2026-12-06"), [...early, txn("2026-12-28", 1)])).toBe(3)
  })

  it("judges a week by the limit it began with", () => {
    const wed = new Date(2026, 11, 16, 12)
    const b = setLimit(logged("2026-12-06"), "shopping", 100, wed)
    expect(b.limits.shopping).toBe(100)
    // Under, then over the 50 it began with, then within the 100.
    expect(count(b, [old(), txn("2026-12-14", 60), txn("2026-12-21", 60), txn("2026-12-28", 1)])).toBe(1)
  })

  it("ignores the digits typed on the way to a limit", () => {
    const b = [1, 15, 150].reduce((x, n) => setLimit(x, "shopping", n, NOW), logged("2026-12-20"))
    expect(b.limitLog).toEqual([{ from: "2026-12-20", limits }, { from: "2027-01-03", limits: { shopping: 150 } }])
    expect(setLimit(b, "shopping", 150, NOW)).toBe(b)
  })

  it("seeds the log with the old limits on a first change, and removes a limit at 0", () => {
    const b = setLimit(budget("2026-12-20", { limits }), "shopping", 0, NOW)
    expect(b.limits).toEqual({})
    expect(b.limitLog).toEqual([{ from: "2026-12-27", limits }, { from: "2027-01-03", limits: {} }])
    expect(setLimit(b, "shopping", 0, NOW)).toBe(b)
    const none = budget("2026-12-20")
    expect(setLimit(none, "fun", 0, NOW)).toBe(none)
  })

  it("hides a removed limit's houses and leaves them alone while there is no limit", () => {
    const off = setLimit(logged("2026-12-06"), "shopping", 0, new Date(2026, 11, 8, 12))
    expect(houseCounts(off, computeBudget(off, txs, {}, NOW).weeks)).toEqual({})
    expect(count({ ...off, limits }, txs)).toBe(1)
  })

  it("gives a saved budget set up partway through this week no house for it", () => {
    expect(startHouses({ ...budget("2026-12-27", { limits }), startDay: "2026-12-28" }, NOW).limitLog![0].from).toBe("2027-01-03")
  })

  it("starts from this week for a saved budget, so earlier weeks never count", () => {
    const b = startHouses(budget("2026-12-06", { limits }), NOW)
    expect(b.limitLog).toEqual([{ from: "2026-12-27", limits }])
    expect(startHouses(b, new Date(2027, 0, 9))).toBe(b)
    expect(count(b, txs)).toBe(0)
    expect(count(b, [...txs, txn("2027-01-04", 1)], new Date(2027, 0, 5, 12))).toBe(1)
    expect(count(budget("2026-12-06", { limits }), txs)).toBe(0)
  })

  it("starts the log next week when set up midweek, this week on a Sunday", () => {
    expect(startBudget(200, limits, NOW).limitLog).toEqual([{ from: "2027-01-03", limits }])
    expect(startBudget(200, limits, new Date(2026, 11, 27, 9)).limitLog).toEqual([{ from: "2026-12-27", limits }])
  })

  it("keeps the same count after weeks lock, without counting any twice", () => {
    const b = logged("2026-12-06")
    const locked = lockWeeks(b, txs, {}, "2026-12-29", NOW)
    expect(locked.houses).toEqual({ through: "2026-12-13", count: { shopping: 0 } })
    expect(count(locked, txs)).toBe(count(b, txs))
    expect(lockWeeks(locked, txs, {}, "2026-12-29", NOW)).toBe(locked)
    // A lock lost on the way must not add its week again.
    expect(count({ ...locked, locked: [] }, txs)).toBe(1)
    // Locked weeks are history, whatever the bank says later.
    expect(count(locked, [old(), txn("2026-12-28", 1)])).toBe(1)
  })

  it("folds nothing when locking without a log", () => {
    const locked = lockWeeks(budget("2026-12-06", { limits }), txs, {}, "2026-12-29", NOW)
    expect(locked.locked).toHaveLength(2)
    expect(locked).not.toHaveProperty("houses")
    expect(count(startHouses(locked, NOW), txs)).toBe(0)
  })

  it("gives locked weeks no category spending rather than zeros", () => {
    const { weeks } = computeBudget(lockWeeks(logged("2026-12-13"), txs, {}, "2026-12-29", NOW), txs, {}, NOW)
    expect(weeks[0].groupSpent).toBeUndefined()
    expect(weeks[2].groupSpent?.shopping).toBe(1)
  })

  it("keeps earned houses when starting over", () => {
    const b = logged("2026-12-06")
    const r = resetBudget(b, NOW, txs, {})
    expect(r.houses).toEqual({ through: "2026-12-20", count: { shopping: 1 } })
    expect(r.limitLog).toEqual([{ from: "2027-01-03", limits }])
    expect(count(r, txs)).toBe(1)
    expect(resetBudget(r, NOW, txs, {})).toEqual(r)
    // Only what is finished and the bank has reached.
    expect(resetBudget(b, NOW, [old(), txn("2026-12-22", 1)], {}).houses?.through).toBe("2026-12-13")
  })
})

describe("free parking", () => {
  const park = (b: WeeklyBudget, txs: Txn[], ...out: Txn[]) => out.reduce((x, t) => setMark(x, txs, t, "out"), b)

  it("lists left-out purchases by week, with totals in whole cents", () => {
    const a = txn("2026-12-28", 10.1)
    const c = txn("2026-12-27", 20.2)
    const d = txn("2026-12-21", 30)
    const e = txn("2026-12-02", 40)
    const nov = txn("2026-11-20", 500)
    const saved = txn("2026-12-28", 7)
    const txs = [old(), a, c, d, e, nov, saved]
    const b = setMark(park(budget("2026-12-20"), txs, c, nov, e, a, d), txs, saved, "saved")
    const r = parkedPurchases(b, txs, {}, NOW)
    expect(r.week.map((p) => p.t)).toEqual([a, c])
    expect(r.earlier.map((p) => p.t)).toEqual([d, e, nov])
    expect([r.weekTotal, r.monthTotal]).toEqual([30.3, 100.3])
    expect(r.week[0]).toMatchObject({ group: "shopping", mark: "out", counted: 0, drawn: 0 })
  })

  it("still finds purchases in locked weeks and after a new bank id", () => {
    const a = txn("2026-12-14", 25, { merchant_name: "Cafe" })
    const b = lockWeeks(park(budget("2026-12-13"), [a], a), [old(), a, txn("2026-12-28", 1)], {}, "2026-12-29", NOW)
    expect(parkedPurchases(b, [{ ...a, transaction_id: "new" }], {}, NOW).earlier).toHaveLength(1)
    expect(parkedPurchases(budget("2026-12-13"), [a], {}, NOW).earlier).toEqual([])
  })

  it("can only be undone for this week or last week while unlocked", () => {
    const can = (date: string, b = budget("2026-12-06")) => canUnpark(b, txn(date, 1), NOW)
    expect([can("2026-12-28"), can("2026-12-20"), can("2026-12-19")]).toEqual([true, true, false])
    expect(can("2026-12-21", budget("2026-12-06", { locked: [{ week: "2026-12-20", goal: 1, owedIn: 0, spent: 0, drawn: 0 }] }))).toBe(false)
  })
})
