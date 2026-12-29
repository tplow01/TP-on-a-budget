import { fmt2 } from "./budget"
import { merchantKey } from "./merchant"
import type { LabelId } from "./labels"
import { labelOf, monthKey, purchaseDate, spendAmount, type CategoryOverrides, type Txn } from "./transactions"

/** Eight spending categories, one for each colour set on the board. Every label belongs to exactly one. */
export const SPEND_GROUPS = [
  { id: "home", name: "Home & bills", band: "bg-[#8b4a2b]", ink: "text-white", labels: ["rent", "utilities", "phone_internet", "insurance", "loans", "fees", "government", "home"] },
  { id: "groceries", name: "Groceries", band: "bg-[#a9ddf3]", ink: "text-[#111]", labels: ["groceries"] },
  { id: "eating", name: "Eating out", band: "bg-[#c42a7c]", ink: "text-white", labels: ["eating_out", "coffee", "delivery"] },
  { id: "around", name: "Getting around", band: "bg-[#f7941d]", ink: "text-[#111]", labels: ["transport", "travel"] },
  { id: "shopping", name: "Shopping", band: "bg-[#d8222a]", ink: "text-white", labels: ["shopping"] },
  { id: "fun", name: "Fun", band: "bg-[#f7e31d]", ink: "text-[#111]", labels: ["going_out", "entertainment"] },
  { id: "health", name: "Health & care", band: "bg-[#1a7a3f]", ink: "text-white", labels: ["gym", "medical", "personal_care"] },
  { id: "else", name: "Everything else", band: "bg-[#0b4a9c]", ink: "text-white", labels: ["sent_to_people", "services", "unsorted"] },
] as const satisfies ReadonlyArray<{ id: string; name: string; band: string; ink: string; labels: readonly LabelId[] }>

export type GroupId = (typeof SPEND_GROUPS)[number]["id"]

export const groupOf = (label: LabelId) => SPEND_GROUPS.find((g) => (g.labels as readonly LabelId[]).includes(label))!

export interface Place { key: string; name: string; total: number; rows: Txn[] }

export interface GroupSummary {
  id: GroupId
  total: number
  /** Purchases and refunds, newest first. */
  rows: Txn[]
  /** Change on the month before (same days of it while the month is still running). Null if that month isn't fully synced. */
  change: number | null
}

/** Refunds net off purchases, so anything shown can go below zero. */
const sum = (rows: Txn[], overrides?: CategoryOverrides) => rows.reduce((s, t) => s + spendAmount(t, overrides), 0)

/** Money with a true minus sign for refunds. */
export const signed = (n: number, format: (n: number) => string = fmt2) => (n < 0 ? `−${format(-n)}` : format(n))

const prevMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number)
  return monthKey(new Date(y, m - 2, 1))
}

/** Months that have synced history, oldest first, always ending with the current one. */
export function spendMonths(txs: Txn[], now: Date): string[] {
  const current = monthKey(now)
  const earliest = txs.reduce((m, t) => (purchaseDate(t).slice(0, 7) < m ? purchaseDate(t).slice(0, 7) : m), current)
  const out: string[] = []
  for (let month = current; month >= earliest; month = prevMonth(month)) out.unshift(month)
  return out
}

export function groupSummaries(txs: Txn[], month: string, now: Date, overrides?: CategoryOverrides): GroupSummary[] {
  const prev = prevMonth(month)
  const earliest = txs.reduce((m, t) => (t.date < m ? t.date : m), "9999-99-99")
  const prevFull = earliest <= `${prev}-01`
  const lastDay = month === monthKey(now) ? now.getDate() : 31

  return SPEND_GROUPS.map((group) => {
    const mine = txs.filter((t) => {
      const label = spendAmount(t, overrides) !== 0 ? labelOf(t, overrides) : null
      return label !== null && (group.labels as readonly LabelId[]).includes(label)
    })
    const rows = mine.filter((t) => purchaseDate(t).slice(0, 7) === month).sort((a, b) => purchaseDate(b).localeCompare(purchaseDate(a)))
    const before = mine.filter((t) => purchaseDate(t).slice(0, 7) === prev && Number(purchaseDate(t).slice(8, 10)) <= lastDay)
    const total = sum(rows, overrides)
    return { id: group.id, total, rows, change: prevFull ? total - sum(before, overrides) : null }
  })
}

/** Purchases grouped by where they were made, biggest first. */
export function placesIn(rows: Txn[], overrides?: CategoryOverrides): Place[] {
  const map = new Map<string, Txn[]>()
  for (const t of rows) map.set(merchantKey(t), [...(map.get(merchantKey(t)) ?? []), t])
  return [...map.entries()]
    .map(([key, list]) => ({ key, name: (list[0].merchant_name || list[0].name || key).trim(), total: sum(list, overrides), rows: list }))
    .sort((a, b) => b.total - a.total)
}
