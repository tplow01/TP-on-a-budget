import type { ChanceCard } from "./chance"
import { BILL_LABELS } from "./labels"
import { merchantKey } from "./insights"
import { detectRecurring } from "./recurring"
import { groupOf, SPEND_GROUPS, type GroupId } from "./spendGroups"
import { labelOf, purchaseDate, spendAmount, type CategoryOverrides, type Txn } from "./transactions"

/** out: left out. saved: paid from savings. in: counted even though it looks like a bill. */
export type MarkKind = "out" | "saved" | "in"
/** A choice about one purchase. Merchant, amount and date find it again if the bank gives it a new id. */
export interface Mark { id: string; merchant: string; amount: number; date: string; kind: MarkKind }
/** `carried` is what is still owed once this week is over. */
export interface LockedWeek { week: string; goal: number; owedIn: number; spent: number; drawn: number; carried?: number }
export interface WeeklyBudget {
  start: string
  /** The day it was set up; that week only gets the days that were left. */
  startDay?: string
  /** Sorted by `from`. `was` is the goal a week began with, kept while it is lowered. */
  goals: { from: string; amount: number; was?: number }[]
  limits: Partial<Record<GroupId, number>>
  marks: Mark[]
  locked: LockedWeek[]
  /** The limits each week began with, sorted by `from`. Houses count from the first entry. */
  limitLog?: { from: string; limits: WeeklyBudget["limits"] }[]
  /** Houses earned up to and including week `through`, since locked weeks keep no categories. */
  houses?: { through: string; count: Partial<Record<GroupId, number>> }
  chance?: { week: string; card: ChanceCard; dice: [number, number] }
}
export interface Purchase { t: Txn; group: GroupId; mark: MarkKind | null; counted: number; drawn: number }
export interface Week extends LockedWeek {
  carried: number
  /** Owed from before that this week's payment leaves for later. */
  later: number
  available: number
  result: number
  added: number
  /** The savings pot once this week is over. */
  pot: number
  locked: boolean
  /** Over, but the bank's purchases haven't got past it yet, so nothing is saved for it. */
  waiting: boolean
  rows: Purchase[]
  bills: Purchase[]
  /** Counted spending by category. Absent on locked weeks, which don't keep it: not zero. */
  groupSpent?: Record<GroupId, number>
}
export interface HistoryWeek { week: string; total: number; byGroup: Record<GroupId, number> }

/** The most of the goal one week pays back. */
const PAYBACK = 0.25
const DAY = 86400000

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const parse = (s: string) => new Date(`${s.slice(0, 10)}T12:00:00`)
const cents = (n: number) => Math.round(n * 100) / 100
const daysApart = (a: string, b: string) => Math.abs(parse(a).getTime() - parse(b).getTime()) / DAY

export function weekStartOf(d: Date): string {
  return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay(), 12))
}
export function addWeeks(week: string, n: number): string {
  const d = parse(week)
  d.setDate(d.getDate() + 7 * n)
  return iso(d)
}

export function startBudget(goal: number, limits: WeeklyBudget["limits"], now: Date): WeeklyBudget {
  const start = weekStartOf(now)
  // A part week is an easy win, so houses start with the first whole one.
  const from = now.getDay() ? addWeeks(start, 1) : start
  return { start, startDay: iso(now), goals: [{ from: start, amount: goal }], limits, marks: [], locked: [], limitLog: [{ from, limits }] }
}

/** The limit applies to warnings at once, but to houses from next week. 0 removes it. */
export function setLimit(b: WeeklyBudget, group: GroupId, amount: number, now: Date): WeeklyBudget {
  if ((b.limits[group] ?? 0) === Math.max(0, amount)) return b
  const limits = { ...b.limits }
  if (amount > 0) limits[group] = amount
  else delete limits[group]
  const next = addWeeks(weekStartOf(now), 1)
  const log = startHouses(b, now).limitLog!
  const limitLog = [...log.filter((e) => e.from !== next), { from: next, limits }].sort((a, c) => a.from.localeCompare(c.from))
  return { ...b, limits, limitLog }
}

/** Budgets saved before houses start counting from now, or from Sunday if this is a part first week. */
export function startHouses(b: WeeklyBudget, now: Date): WeeklyBudget {
  if (b.limitLog?.length) return b
  const week = weekStartOf(now)
  return { ...b, limitLog: [{ from: (b.startDay ?? "") > week ? addWeeks(week, 1) : week, limits: b.limits }] }
}

/** A cut applies now. A rise waits for next week, so it can't wipe out this week's overspend. */
export function setGoal(b: WeeklyBudget, amount: number, now: Date): WeeklyBudget {
  const from = weekStartOf(now)
  const entry = b.goals.find((g) => g.from === from)
  const ceiling = entry ? (entry.was ?? entry.amount) : goalFor(b, from)
  const goals = b.goals.filter((g) => g.from < from)
  if (amount < ceiling) goals.push({ from, amount, was: ceiling })
  else goals.push({ from, amount: ceiling })
  if (amount > ceiling) goals.push({ from: addWeeks(from, 1), amount })
  return { ...b, goals }
}

/** The full weekly goal in force that week. */
export const goalFor = (b: WeeklyBudget, week: string) => b.goals.reduce((amount, g) => (g.from <= week ? g.amount : amount), b.goals[0]?.amount ?? 0)

/** The goal from next week on, which is what the stepper shows. */
export const plannedGoal = (b: WeeklyBudget, now: Date) => goalFor(b, addWeeks(weekStartOf(now), 1))

const HOTEL = 5

/** The tally with these finished weeks added. Weeks already in it, or before the log, are passed over. */
function foldHouses(b: WeeklyBudget, finished: Week[]): WeeklyBudget["houses"] {
  let houses = b.houses
  for (const w of finished) {
    if (!w.groupSpent || w.waiting || (houses && w.week <= houses.through)) continue
    const limits = b.limitLog?.filter((e) => e.from <= w.week).pop()?.limits
    if (!limits) continue
    const count = { ...houses?.count }
    for (const { id } of SPEND_GROUPS) {
      const limit = limits[id]
      if (limit) count[id] = Math.max(0, Math.min(HOTEL, (count[id] ?? 0) + (w.groupSpent[id] <= limit ? 1 : -1)))
    }
    houses = { through: w.week, count }
  }
  return houses
}

/** 0 to 5 (a hotel) for each category with a limit. `weeks` is from computeBudget, this week last. */
export function houseCounts(b: WeeklyBudget, weeks: Week[]): Partial<Record<GroupId, number>> {
  const count = foldHouses(b, weeks.slice(0, -1))?.count
  return Object.fromEntries(SPEND_GROUPS.filter((g) => b.limits[g.id]).map((g) => [g.id, count?.[g.id] ?? 0]))
}

/** Start again from today. A goal rise still waits, or this would be a way round that.
    Earned houses stay, so pass the transactions or unlocked weeks are lost. */
export function resetBudget(b: WeeklyBudget, now: Date, txs: Txn[] = [], overrides: CategoryOverrides = {}): WeeklyBudget {
  const houses = foldHouses(b, computeBudget(b, txs, overrides, now).weeks.slice(0, -1))
  const goal = goalFor(b, weekStartOf(now))
  const planned = plannedGoal(b, now)
  const fresh = startBudget(goal, b.limits, now)
  if (planned > goal) fresh.goals.push({ from: addWeeks(fresh.start, 1), amount: planned })
  // Money "paid from savings" has no savings to come from any more.
  return { ...fresh, marks: b.marks.filter((m) => m.kind !== "saved"), ...(houses && { houses }) }
}

/** A goal cut down to the days left in the week, that day included. */
export const partGoal = (goal: number, from: Date) => Math.round((goal * (7 - from.getDay())) / 7)

const fingerprint = (m: Mark, t: Txn) => m.merchant === merchantKey(t) && Math.abs(m.amount - Number(t.amount)) < 0.005 && m.date === purchaseDate(t)
/** A pending purchase often posts with a tip or a final price. */
const similar = (m: Mark, t: Txn) =>
  m.merchant === merchantKey(t) && daysApart(m.date, purchaseDate(t)) <= 3 && Number(t.amount) >= m.amount * 0.8 && Number(t.amount) <= m.amount * 1.5

/** Which mark belongs to which transaction: by id, then exactly, then closest. Each is used once. */
export function matchMarks(marks: Mark[], txs: Txn[]): Map<string, Mark> {
  const out = new Map<string, Mark>()
  const left = new Set(marks)
  const take = (t: Txn, m: Mark | undefined) => {
    if (!m || out.has(t.transaction_id) || !left.has(m)) return
    out.set(t.transaction_id, m)
    left.delete(m)
  }
  for (const t of txs) take(t, marks.find((m) => m.id === t.transaction_id))
  for (const t of txs) if (!out.has(t.transaction_id)) take(t, [...left].find((m) => fingerprint(m, t)))
  const near = [...left].flatMap((m) => txs.filter((t) => !out.has(t.transaction_id) && similar(m, t)).map((t) => ({ m, t })))
  near.sort((a, b) => daysApart(a.m.date, purchaseDate(a.t)) - daysApart(b.m.date, purchaseDate(b.t)) || Math.abs(Number(a.t.amount) - a.m.amount) - Math.abs(Number(b.t.amount) - b.m.amount))
  for (const { m, t } of near) take(t, m)
  return out
}

export function setMark(b: WeeklyBudget, txs: Txn[], t: Txn, kind: MarkKind | null): WeeklyBudget {
  const mine = matchMarks(b.marks, txs).get(t.transaction_id)
  const marks = b.marks.filter((m) => m !== mine && m.id !== t.transaction_id)
  if (kind) marks.push({ id: t.transaction_id, merchant: merchantKey(t), amount: Number(t.amount), date: purchaseDate(t), kind })
  return { ...b, marks }
}

export type Row = { t: Txn; group: GroupId }

/** Purchases, newest first, told apart from bills. */
export function sortSpending(txs: Txn[], overrides: CategoryOverrides, marks: Map<string, Mark>, now: Date) {
  const monthly = new Set(
    detectRecurring(txs, overrides, now).recurring.filter((r) => r.cadence === "monthly").flatMap((r) => r.txns.map((t) => t.transaction_id)),
  )
  const buys: Row[] = []
  const bills: Row[] = []
  for (const t of txs) {
    const label = Number(t.amount) > 0 ? labelOf(t, overrides) : null
    if (!label) continue
    const bill = marks.get(t.transaction_id)?.kind !== "in" && (BILL_LABELS.has(label) || monthly.has(t.transaction_id))
    ;(bill ? bills : buys).push({ t, group: groupOf(label).id })
  }
  const newest = (a: Row, c: Row) => purchaseDate(c.t).localeCompare(purchaseDate(a.t))
  return { buys: buys.sort(newest), bills: bills.sort(newest) }
}

/** Refunds that undo a purchase which counted, each filed under that purchase's group. */
function matchRefunds(buys: Row[], txs: Txn[], overrides: CategoryOverrides, marks: Map<string, Mark>, first: string): Row[] {
  const open = buys
    .filter(({ t }) => purchaseDate(t) >= first && !["out", "saved"].includes(marks.get(t.transaction_id)?.kind ?? ""))
    .map((r) => ({ ...r, key: merchantKey(r.t), left: Number(r.t.amount) }))
  const out: Row[] = []
  const refunds = txs.filter((t) => spendAmount(t, overrides) < 0).sort((a, b) => purchaseDate(a).localeCompare(purchaseDate(b)))
  for (const t of refunds) {
    const amount = -Number(t.amount)
    const key = merchantKey(t)
    // `open` is newest first, so the first hit is the nearest.
    const hit = open.find((r) => r.key === key && r.left >= amount - 0.005 && purchaseDate(r.t) <= purchaseDate(t))
    if (!hit) continue
    hit.left = cents(hit.left - amount)
    out.push({ t, group: hit.group })
  }
  return out
}

function byWeek(rows: Row[]) {
  const weeks = new Map<string, Row[]>()
  for (const r of rows) {
    const week = weekStartOf(parse(purchaseDate(r.t)))
    weeks.set(week, [...(weeks.get(week) ?? []), r])
  }
  return weeks
}

/** The first day we have history for, or null with none. */
const earliestDay = (txs: Txn[]) => (txs.length ? txs.reduce((m, t) => (purchaseDate(t) < m ? purchaseDate(t) : m), purchaseDate(txs[0])) : null)

/** The newest day the bank has reported anything for. */
const lastDay = (txs: Txn[]) => txs.reduce((m, t) => (t.date > m ? t.date : m), "")

const noSpend = () => Object.fromEntries(SPEND_GROUPS.map((g) => [g.id, 0])) as Record<GroupId, number>

function byGroup(rows: Purchase[]) {
  const out = noSpend()
  for (const r of rows) out[r.group] = cents(out[r.group] + r.counted)
  return out
}

export function computeBudget(b: WeeklyBudget, txs: Txn[], overrides: CategoryOverrides, now: Date) {
  const thisWeek = weekStartOf(now)
  const marks = matchMarks(b.marks, txs)
  const first = b.startDay ?? b.start
  const { buys, bills } = sortSpending(txs, overrides, marks, now)
  const mine = (rows: Row[]) => byWeek(rows.filter((r) => !b.startDay || purchaseDate(r.t) >= b.startDay))
  const buyWeeks = mine(buys)
  const billWeeks = mine(bills)
  const refundWeeks = mine(matchRefunds(buys, txs, overrides, marks, first))
  const stored = new Map(b.locked.map((w) => [w.week, w]))
  const earliest = earliestDay(txs)
  const fed = lastDay(txs)

  const weeks: Week[] = []
  let pot = 0
  let owed = 0
  for (let week = b.start < thisWeek ? b.start : thisWeek; week <= thisWeek; week = addWeeks(week, 1)) {
    const locked = stored.get(week)
    if (!locked && week !== thisWeek && (earliest === null || earliest > week)) continue

    let rows: Purchase[] = []
    let apart: Purchase[] = []
    let w: LockedWeek
    if (locked) {
      w = locked
    } else {
      let spare = pot
      // Oldest first, so the pot goes to whatever was bought first.
      rows = [...(buyWeeks.get(week) ?? [])].reverse().map(({ t, group }) => {
        const amount = Number(t.amount)
        const mark = marks.get(t.transaction_id)?.kind ?? null
        const drawn = mark === "saved" ? cents(Math.min(spare, amount)) : 0
        spare = cents(spare - drawn)
        const counted = mark === "out" ? 0 : cents(amount - drawn)
        return { t, group, mark, counted, drawn }
      })
      rows.push(...(refundWeeks.get(week) ?? []).map(({ t, group }) => ({ t, group, mark: null, counted: Number(t.amount), drawn: 0 })))
      rows.sort((a, c) => purchaseDate(c.t).localeCompare(purchaseDate(a.t)))
      apart = (billWeeks.get(week) ?? []).map(({ t, group }) => ({ t, group, mark: marks.get(t.transaction_id)?.kind ?? null, counted: 0, drawn: 0 }))
      const goal = goalFor(b, week)
      w = {
        week,
        goal: b.startDay && weekStartOf(parse(b.startDay)) === week ? partGoal(goal, parse(b.startDay)) : goal,
        owedIn: cents(Math.min(owed, goalFor(b, week) * PAYBACK)),
        spent: cents(rows.reduce((s, r) => s + r.counted, 0)),
        drawn: cents(rows.reduce((s, r) => s + r.drawn, 0)),
      }
    }
    const available = cents(w.goal - w.owedIn)
    const result = cents(available - w.spent)
    const later = Math.max(0, cents(owed - w.owedIn))
    // An underspend clears what is still owed before anything is saved.
    const waiting = !locked && week !== thisWeek && fed < addWeeks(week, 1)
    const added = waiting ? 0 : Math.max(0, cents(result - later))
    const carried = locked?.carried ?? Math.max(0, cents(later - result))
    owed = carried
    pot = cents(pot - w.drawn + added)
    weeks.push({ ...w, carried, later, available, result, added, pot, locked: Boolean(locked), waiting, rows, bills: apart, ...(!locked && { groupSpent: byGroup(rows) }) })
  }

  const current = weeks[weeks.length - 1]
  // This week's savings are not in the pot until the week is over.
  return { weeks, current, saved: cents(current.pot - current.added), groupSpent: byGroup(current.rows) }
}

/** When every bank was last read in full, or null if one has failed since it last was. */
export function lastSynced(accounts: { item_id: string; updated_at: string }[], syncErrors: { item_id: string; created_at: string }[] | null): string | null {
  // Without the error log we can't tell, so don't claim it.
  if (!syncErrors) return null
  const banks = new Map<string, string>()
  for (const a of accounts) {
    const seen = banks.get(a.item_id)
    if (!seen || Date.parse(a.updated_at) > Date.parse(seen)) banks.set(a.item_id, a.updated_at)
  }
  let oldest: string | null = null
  for (const [bank, at] of banks) {
    // Balances can refresh while transactions fail.
    if (syncErrors.some((e) => e.item_id === bank && Date.parse(e.created_at) > Date.parse(at))) return null
    if (oldest === null || Date.parse(at) < Date.parse(oldest)) oldest = at
  }
  return oldest
}

/** Store finished weeks so later bank changes cannot move the pot. Last week stays open. */
export function lockWeeks(b: WeeklyBudget, txs: Txn[], overrides: CategoryOverrides, syncedAt: string | null, now: Date): WeeklyBudget {
  if (!syncedAt || !txs.length) return b
  const synced = iso(new Date(syncedAt))
  // Proof the transaction feed, not just the balances, got past a week.
  const fed = lastDay(txs)
  const lastWeek = addWeeks(weekStartOf(now), -1)
  const fresh: LockedWeek[] = []
  const folded: Week[] = []
  for (const w of computeBudget(b, txs, overrides, now).weeks) {
    if (w.locked) continue
    const end = addWeeks(w.week, 1)
    if (w.week >= lastWeek || synced < end || fed < end) break
    fresh.push({ week: w.week, goal: w.goal, owedIn: w.owedIn, spent: w.spent, drawn: w.drawn, carried: w.carried })
    folded.push(w)
  }
  if (!fresh.length) return b
  // Locked weeks forget their categories, so count their houses now.
  const houses = foldHouses(b, folded)
  return { ...b, locked: [...b.locked, ...fresh], ...(houses && { houses }) }
}

/** The first draw of a week stands, on every device. Cards from before they had a `why` can be drawn again. */
export function setChance(b: WeeklyBudget, now: Date, draw: { card: ChanceCard; dice: [number, number] }): WeeklyBudget {
  const week = weekStartOf(now)
  return b.chance?.card.why && b.chance.week >= week ? b : { ...b, chance: { week, ...draw } }
}

export function chanceNow(b: WeeklyBudget, now: Date): NonNullable<WeeklyBudget["chance"]> | null {
  return b.chance?.card.why && b.chance.week === weekStartOf(now) ? b.chance : null
}

/** Purchases left out of the budget: this week's, and all before, newest first. */
export function parkedPurchases(b: WeeklyBudget, txs: Txn[], overrides: CategoryOverrides, now: Date) {
  const marks = matchMarks(b.marks, txs)
  const parked: Purchase[] = txs
    .filter((t) => marks.get(t.transaction_id)?.kind === "out" && Number(t.amount) > 0)
    .flatMap((t) => {
      const label = labelOf(t, overrides)
      return label ? [{ t, group: groupOf(label).id, mark: "out" as const, counted: 0, drawn: 0 }] : []
    })
    .sort((a, c) => purchaseDate(c.t).localeCompare(purchaseDate(a.t)))
  const thisWeek = weekStartOf(now)
  const inWeek = (p: Purchase) => weekStartOf(parse(purchaseDate(p.t))) === thisWeek
  const sum = (rows: Purchase[]) => cents(rows.reduce((s, p) => s + Number(p.t.amount), 0))
  const week = parked.filter(inWeek)
  return {
    week,
    earlier: parked.filter((p) => !inWeek(p)),
    weekTotal: sum(week),
    monthTotal: sum(parked.filter((p) => purchaseDate(p.t).slice(0, 7) === iso(now).slice(0, 7))),
  }
}

/** Only this week and last can still change their minds. */
export function canUnpark(b: WeeklyBudget, t: Txn, now: Date): boolean {
  const week = weekStartOf(parse(purchaseDate(t)))
  return week >= addWeeks(weekStartOf(now), -1) && !b.locked.some((w) => w.week === week)
}

/** Up to 8 full weeks before this one, oldest first, including weeks with nothing spent. */
export function weeklyHistory(b: WeeklyBudget | null, txs: Txn[], overrides: CategoryOverrides, now: Date): HistoryWeek[] {
  const earliest = earliestDay(txs)
  if (earliest === null) return []
  const marks = matchMarks(b?.marks ?? [], txs)
  const buys = sortSpending(txs, overrides, marks, now).buys.filter(({ t }) => !["out", "saved"].includes(marks.get(t.transaction_id)?.kind ?? ""))
  const refunds: Row[] = txs.filter((t) => spendAmount(t, overrides) < 0).map((t) => ({ t, group: groupOf(labelOf(t, overrides)!).id }))
  const weeks = byWeek([...buys, ...refunds])
  const out: HistoryWeek[] = []
  for (let back = 8; back >= 1; back--) {
    const week = addWeeks(weekStartOf(now), -back)
    if (earliest > week) continue
    const byGroup = noSpend()
    for (const { t, group } of weeks.get(week) ?? []) byGroup[group] = cents(byGroup[group] + Number(t.amount))
    // A week of returns is a week of nothing spent, not less than nothing.
    for (const g of SPEND_GROUPS) byGroup[g.id] = Math.max(0, byGroup[g.id])
    out.push({ week, total: cents(Object.values(byGroup).reduce((s, v) => s + v, 0)), byGroup })
  }
  return out
}

export const average = (values: number[]): number | null => (values.length < 2 ? null : Math.round(values.reduce((s, v) => s + v, 0) / values.length))

export function suggestGoal(history: HistoryWeek[]): number | null {
  const mean = average(history.map((w) => w.total))
  return mean === null ? null : Math.max(10, Math.round(mean / 10) * 10)
}

/** How much of the week has gone, today included, and whether spending is running well ahead of it. */
export function weekPace(current: Week, now: Date, startDay?: string): { elapsed: number; ahead: boolean } {
  const from = startDay && weekStartOf(parse(startDay)) === current.week ? parse(startDay).getDay() : 0
  const gone = now.getDay() - from + 1
  const elapsed = gone / (7 - from)
  const { spent, available } = current
  // One day in is too soon to call, and on the last day there is nothing left to pace.
  const ahead = available > 0 && spent <= available && elapsed < 1 && gone > 1 && spent / available > elapsed + 0.15
  return { elapsed, ahead }
}

/** A more realistic goal, offered once most recent weeks have gone over. */
export function goalAdvice(b: WeeklyBudget, weeks: Week[], history: HistoryWeek[], now: Date): number | null {
  const thisWeek = weekStartOf(now)
  const recent = weeks.filter((w) => w.week < thisWeek && !w.waiting).slice(-4)
  // Against the full goal: a week over only because of payback says nothing about the goal.
  if (recent.filter((w) => w.spent > w.goal).length < 3) return null
  const suggested = suggestGoal(history)
  return suggested !== null && suggested > plannedGoal(b, now) ? suggested : null
}
