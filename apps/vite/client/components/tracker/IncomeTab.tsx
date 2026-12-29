import { useState } from "react"
import type { BudgetActions } from "../../hooks/useBudget"
import type { TrackerData } from "../../hooks/useTrackerData"
import { fmt, fmt2, type BudgetState } from "../../lib/budget"
import { incomeChange, incomeMonths } from "../../lib/incomeHistory"
import { incomeBySource } from "../../lib/insights"
import { monthKey } from "../../lib/transactions"
import { CountUp } from "../budget/CountUp"
import { IncomeSkeleton } from "./Skeletons"

interface Props {
  data: TrackerData
  state: BudgetState
  actions: BudgetActions
  onOpenProfile: () => void
  initialMonth?: string
}

const shortDate = (s: string) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).toLocaleDateString(undefined, { month: "short", day: "numeric" })

export function IncomeTab({ data, initialMonth }: Props) {
  const { txs } = data
  const [picked, setPicked] = useState<string | null>(initialMonth ?? null)

  if (txs === null) return <IncomeSkeleton />

  const now = new Date()
  const months = incomeMonths(txs, now)
  const month = months.some((m) => m.month === picked) ? picked! : monthKey(now)
  const nameOf = (key: string, style: "long" | "short" = "long") => new Date(+key.slice(0, 4), +key.slice(5, 7) - 1, 1).toLocaleDateString(undefined, { month: style })
  const monthName = nameOf(month)
  const sources = incomeBySource(txs, month)
  const total = sources.reduce((s, g) => s + g.total, 0)
  const change = incomeChange(txs, months, month, now)
  const prevName = change === null ? "" : nameOf(months[months.findIndex((m) => m.month === month) - 1].month)
  const against = month === monthKey(now) ? `this point in ${prevName}` : prevName
  const max = Math.max(1, ...months.map((m) => m.total))

  return (
    <div className="space-y-ds-md">
      <section className="rounded-lg border border-line bg-card">
        <div aria-hidden="true" className="deed-band bg-success" />
        <h2 className="px-5 pt-5 font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Came in · {monthName}</h2>
        <div aria-live="polite" className="space-y-ds-sm px-5 pb-5 pt-ds-md">
          <p className="font-display text-[44px] font-black leading-none tabular-nums">{fmt(total)}</p>
          <p className="font-body text-[14px] text-muted-foreground">
            {change === null ? "No earlier month to compare yet" : Math.abs(change) < 1 ? `Same as ${against}` : <><span className="font-caption">{fmt(Math.abs(change))}</span> {change > 0 ? "more" : "less"} than {against}</>}
          </p>
        </div>
        {months.length > 1 ? (
          <div role="group" aria-label="Choose a month" className="grid gap-ds-xs px-ds-md pb-ds-md" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
            {months.map((m) => (
              <button
                key={m.month}
                type="button"
                aria-pressed={m.month === month}
                aria-label={`${nameOf(m.month)} ${fmt(m.total)}${m.full ? "" : ", partly synced"}`}
                onClick={() => setPicked(m.month)}
                className="group flex flex-col items-center gap-ds-xs"
              >
                <span className="font-caption text-[11px] tabular-nums">{fmt(m.total)}{m.full ? "" : "*"}</span>
                <span className="flex h-24 w-full items-end">
                  <span className="w-full rounded-t-lg border border-line bg-muted group-aria-pressed:bg-success" style={{ height: `${Math.max(4, (m.total / max) * 100)}%` }} />
                </span>
                <span className="font-label text-[12px] text-muted-foreground group-aria-pressed:text-foreground">{nameOf(m.month, "short")}</span>
              </button>
            ))}
          </div>
        ) : null}
        {months.some((m) => !m.full) ? <p className="px-5 pb-ds-md font-body text-[11px] text-muted-foreground">* only partly synced</p> : null}
      </section>

      <section className="rounded-lg border border-line bg-card">
        <div aria-hidden="true" className="deed-band bg-[hsl(199_60%_45%)]" />
        <h3 className="px-5 pb-ds-xs pt-5 font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Where from</h3>
        {sources.length === 0 ? (
          <p className="px-5 pb-5 pt-ds-sm font-body text-[14px] text-muted-foreground">Nothing came in during {monthName}.</p>
        ) : (
          <ul className="divide-y divide-line-soft">
            {sources.map((g) => (
              <li key={`${g.kind}|${g.source}`} className="space-y-ds-xs px-5 py-ds-md">
                <div className="flex items-baseline justify-between gap-ds-sm">
                  <span className="truncate font-body text-body font-bold">{g.source}</span>
                  <span className="shrink-0 font-caption text-[15px] font-bold text-success tabular-nums">{fmt2(g.total)}</span>
                </div>
                <ul>
                  {g.entries.map((e) => (
                    <li key={e.transaction_id} className="flex justify-between gap-ds-sm font-body text-caption text-muted-foreground tabular-nums">
                      <span>{shortDate(e.date)}</span>
                      {g.entries.length > 1 ? <span className="font-caption">{fmt2(e.amount)}</span> : null}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
