import { BILL_LABELS } from "./labels"
import { merchantKey } from "./merchant"
import { detectRecurring } from "./recurring"
import { SPEND_GROUPS, type GroupId } from "./spendGroups"
import { labelOf, purchaseDate, type CategoryOverrides, type Txn } from "./transactions"
import { addWeeks, chanceNow, houseCounts, setChance, matchMarks, sortSpending, weekStartOf, type HistoryWeek, type Week, type WeeklyBudget } from "./weekly"

export interface ChanceCard {
  id: string
  big: string
  /** The fact. */
  line: string
  /** What is behind it, or what it adds up to. */
  why: string
  /** Where it comes from. */
  sub: string
}
type Draw = { card: ChanceCard; dice: [number, number] }
// They live with the budget, so it needn't import this file back.
export { chanceNow, setChance }

const pad = (n: number) => String(n).padStart(2, "0")
/** The day `n` days from `now`, as yyyy-mm-dd. */
const day = (now: Date, n = 0) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const dollars = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`
const named = (id: GroupId) => (id === "home" ? "home" : SPEND_GROUPS.find((g) => g.id === id)!.name.toLowerCase())
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)
const mean = (values: number[]) => values.reduce((s, v) => s + v, 0) / values.length
const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`
const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })
const DAYS_A_MONTH = 365 / 12

/**
 * Things that are true and worth knowing: a fact, and what is behind it. Never advice, never a telling-off.
 * A card stays up all week, so nothing on it may depend on the day it is read.
 */
export function chanceCards({ budget, weeks, history, txs, overrides, now }: {
  budget: WeeklyBudget; weeks: Week[]; history: HistoryWeek[]; txs: Txn[]; overrides: CategoryOverrides; now: Date
}): ChanceCard[] {
  const cards: ChanceCard[] = []
  const thisWeek = weekStartOf(now)
  const lastWeek = addWeeks(thisWeek, -1)
  const marks = matchMarks(budget.marks, txs)
  // The same purchases weeklyHistory counts, so every figure agrees with the averages elsewhere.
  const buys = sortSpending(txs, overrides, marks, now).buys.filter(({ t }) => !["out", "saved"].includes(marks.get(t.transaction_id)?.kind ?? ""))
  // As in computeBudget: nothing dated past last week means the bank hasn't finished it.
  const last = txs.some((t) => t.date >= thisWeek) ? history.find((w) => w.week === lastWeek) : undefined
  const before = history.filter((w) => w.week < lastWeek)
  const full = last ? [...before, last] : before
  const within = (from: string, to: string) => buys.filter(({ t }) => purchaseDate(t) >= from && purchaseDate(t) < to)
  const sum = (rows: { t: Txn }[]) => rows.reduce((s, { t }) => s + Number(t.amount), 0)
  const since = (weeksUsed: HistoryWeek[]) => `Your last ${weeksUsed.length} full weeks, not counting bills`

  // Set against usual, last week had one category well down.
  const drops = last && before.length >= 3
    ? SPEND_GROUPS.map(({ id }) => ({ id, spent: last.byGroup[id], usual: mean(before.map((w) => w.byGroup[id])) }))
        .filter((g) => g.usual - g.spent >= 5 && g.usual - g.spent >= g.usual * 0.2)
        .sort((a, b) => b.usual - b.spent - (a.usual - a.spent))
    : []
  if (last && drops.length) {
    const { id, spent, usual } = drops[0]
    const mine = buys.filter((r) => r.group === id)
    const count = mine.filter(({ t }) => purchaseDate(t) >= lastWeek && purchaseDate(t) < thisWeek).length
    const often = Math.round(mine.filter(({ t }) => purchaseDate(t) >= before[0].week && purchaseDate(t) < lastWeek).length / before.length)
    const less = dollars(Math.round(usual) - Math.round(spent))
    cards.push({
      id: "less",
      big: `${less} less`.length > 9 ? less : `${less} less`,
      line: `You spent less than usual on ${named(id)} last week.`,
      why:
        count === 0
          ? `You didn't buy anything there, against a usual ${dollars(usual)}.`
          : count < often
            ? `You bought ${count === 1 ? "once" : `${count} times`} instead of your usual ${often}, so it was fewer purchases that did it.`
            : "You bought about as often as usual, so it was smaller purchases that did it.",
      sub: `${dollars(spent)} against a usual ${dollars(usual)}`,
    })
  }

  // Four weeks against the four before: slow changes nobody notices week to week.
  if (full.length >= 8) {
    const recent = full.slice(-4)
    const earlier = full.slice(-8, -4)
    const shift = SPEND_GROUPS.map(({ id }) => ({ id, now: mean(recent.map((w) => w.byGroup[id])), was: mean(earlier.map((w) => w.byGroup[id])) }))
      // One big purchase is not a trend, in either month: most weeks must be on their own side.
      .filter((g) => g.was > 0 && Math.abs(g.now - g.was) >= Math.max(8, g.was * 0.25))
      .filter((g) => recent.filter((w) => (g.now > g.was ? w.byGroup[g.id] > g.was : w.byGroup[g.id] < g.was)).length >= 3)
      .filter((g) => earlier.filter((w) => (g.now > g.was ? w.byGroup[g.id] < g.now : w.byGroup[g.id] > g.now)).length >= 3)
      .sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was))[0]
    if (shift) {
      const up = shift.now > shift.was
      const gap = Math.abs(Math.round(shift.now) - Math.round(shift.was))
      cards.push({
        id: "shift",
        big: `${up ? "+" : "−"}${dollars(gap)}`,
        line: `Your weekly ${named(shift.id)} spending has gone ${up ? "up" : "down"}.`,
        why: `It averaged ${dollars(shift.now)} a week lately, and ${dollars(shift.was)} the month before. Over a year that's about ${dollars(Math.round((gap * 52) / 10) * 10)} ${up ? "more" : "less"}.`,
        sub: "Your last 4 full weeks against the 4 before",
      })
    }
  }

  // The day of the week the money goes.
  if (full.length >= 4) {
    const rows = within(full[0].week, addWeeks(full[full.length - 1].week, 1))
    const total = sum(rows)
    const days = [0, 1, 2, 3, 4, 5, 6].map((d) => {
      const mine = rows.filter(({ t }) => new Date(`${purchaseDate(t)}T12:00:00`).getDay() === d)
      return { d, spent: sum(mine), weeks: new Set(mine.map(({ t }) => purchaseDate(t))).size }
    })
    const top = [...days].sort((a, b) => b.spent - a.spent)[0]
    const rest = (total - top.spent) / 6
    // Seen in most weeks, so one big shop can't make it a habit.
    if (total > 0 && top.spent >= rest * 1.75 && top.weeks > full.length / 2) {
      const name = longDay(day(new Date(`${full[0].week}T12:00:00`), top.d))
      cards.push({
        id: "day",
        big: dollars(top.spent / full.length),
        line: `${name} is your most expensive day.`,
        why: `That's your average ${name}. Other days average ${dollars(rest / full.length)}, so ${percent(top.spent, total)} of your spending lands on that one day.`,
        sub: since(full),
      })
    }
  }

  // Little purchases, together.
  if (full.length >= 4) {
    const recent = full.slice(-4)
    const rows = within(recent[0].week, addWeeks(recent[3].week, 1))
    const small = rows.filter(({ t }) => Number(t.amount) < 10 && labelOf(t, overrides) !== "sent_to_people")
    if (small.length >= 8 && sum(small) >= 30) {
      cards.push({
        id: "small",
        big: dollars(sum(small)),
        line: `That's what ${small.length} purchases under $10 added up to.`,
        why: `They averaged ${dollars(sum(small) / small.length)} each, and made up ${percent(small.length, rows.length)} of your purchases but ${percent(sum(small), sum(rows))} of the money.`,
        sub: since(recent),
      })
    }
  }

  const today = day(now)
  const monthly = detectRecurring(txs, overrides, now).recurring.filter((r) => r.cadence === "monthly" && labelOf(r.txns[r.txns.length - 1], overrides))
  const due = monthly.filter((r) => r.nextExpected >= today && r.nextExpected <= day(now, 6)).sort((a, b) => a.nextExpected.localeCompare(b.nextExpected))[0]
  if (due) {
    // The card stays up all week, so "tomorrow" would soon be wrong.
    const when = new Date(`${due.nextExpected}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
    // One charge counted by hand means we can't promise the next is left out.
    const apart = !due.txns.some((t) => marks.get(t.transaction_id)?.kind === "in")
    const exact = due.txns.every((t) => Number(t.amount) === Number(due.txns[0].amount))
    const price = `$${due.avgAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    const all = monthly.reduce((s, r) => s + r.avgAmount, 0)
    cards.push({
      id: "due",
      big: exact && due.avgAmount % 1 && price.length <= 9 ? price : dollars(due.avgAmount),
      line: `${due.key} is due ${when}.${apart ? " It isn't part of your weekly budget." : ""}`,
      why:
        monthly.length > 1
          ? `It's one of ${monthly.length} monthly payments. Together they come to ${dollars(all)} a month, or about ${dollars(all / DAYS_A_MONTH)} a day.`
          : `Over a year it comes to ${dollars(due.avgAmount * 12)}.`,
      sub: "Based on past monthly charges",
    })
  }

  // The place gone back to most this month.
  const shops = new Map<string, number[]>()
  const month = buys.filter(({ t }) => purchaseDate(t).slice(0, 7) === today.slice(0, 7))
  for (const { t } of month) {
    const label = labelOf(t, overrides)!
    if (label === "sent_to_people" || label === "unsorted" || BILL_LABELS.has(label)) continue
    shops.set(merchantKey(t), [...(shops.get(merchantKey(t)) ?? []), Number(t.amount)])
  }
  const top = [...shops].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0]
  if (top && top[1].length >= 3) {
    const spent = top[1].reduce((s, v) => s + v, 0)
    cards.push({
      id: "shop",
      big: dollars(spent),
      line: `You bought from ${top[0]} ${top[1].length} times in ${now.toLocaleDateString("en-US", { month: "long" })}.`,
      why: `It's the place you went back to most. About ${dollars(spent / top[1].length)} a time, and ${percent(spent, sum(month))} of what you spent outside bills.`,
      sub: `As of ${now.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
    })
  }

  if (last && before.length >= 3 && last.total > 0 && before.every((w) => w.total > last.total)) {
    const usual = mean(before.map((w) => w.total))
    cards.push({
      id: "lowest",
      big: dollars(last.total),
      line: `Last week was your lowest of the past ${before.length + 1} weeks.`,
      why: `You usually spend about ${dollars(usual)}.${drops.length ? ` The biggest drop was ${named(drops[0].id)}, down ${dollars(Math.round(drops[0].usual) - Math.round(drops[0].spent))}.` : ""}`,
      sub: "Not counting bills",
    })
  }

  const houses = Object.entries(houseCounts(budget, weeks)) as [GroupId, number][]
  const began = budget.limitLog?.filter((e) => e.from <= thisWeek).pop()?.limits
  const spentNow = weeks[weeks.length - 1]?.groupSpent
  // Only while this week can still earn it.
  const near = houses.find(([id, n]) => n === 4 && began?.[id] && (spentNow?.[id] ?? 0) <= began[id]!)
  if (near) {
    const usual = full.length >= 2 ? mean(full.map((w) => w.byGroup[near[0]])) : null
    cards.push({
      id: "near",
      big: "4 houses",
      line: `${capital(named(near[0]))} is one house away from a hotel.`,
      why: `A week within ${dollars(began![near[0]]!)} earns it.${!usual || usual < 1 ? "" : ` Your usual week there is ${dollars(usual)}.`}`,
      sub: "A house for each week within its limit",
    })
  }
  const hotel = houses.find(([, n]) => n === 5)
  if (hotel) {
    const usual = full.length >= 2 ? mean(full.map((w) => w.byGroup[hotel[0]])) : null
    cards.push({
      id: "hotel",
      big: "Hotel",
      line: `You have a hotel on ${named(hotel[0])}.`,
      why: `Its limit is ${dollars(budget.limits[hotel[0]]!)} a week.${usual === null ? "" : ` You've averaged ${dollars(usual)}.`}`,
      sub: "Earned by staying within its limit",
    })
  }

  return cards
}

/** Two dice pick the card. */
export function rollChance(cards: ChanceCard[], random: () => number = Math.random): Draw | null {
  if (!cards.length) return null
  const die = () => 1 + Math.floor(random() * 6)
  const dice: [number, number] = [die(), die()]
  return { card: cards[(dice[0] + dice[1]) % cards.length], dice }
}
