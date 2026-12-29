import { useMemo, useState } from "react"
import type { BudgetActions } from "../../hooks/useBudget"
import type { TrackerData } from "../../hooks/useTrackerData"
import { fmt, fmt2, type BudgetState } from "../../lib/budget"
import { sameDaysCompare } from "../../lib/insights"
import { type LabelId } from "../../lib/labels"
import { detectRecurring } from "../../lib/recurring"
import { cumulativeSpend, usualPace } from "../../lib/spendPace"
import { categoryOf, monthKey, monthPace, purchaseDate } from "../../lib/transactions"
import { DailySpend } from "../budget/DailySpend"
import { LineChart } from "./LineChart"
import { NeedsALook } from "./NeedsALook"
import { SpendSkeleton } from "./Skeletons"
import { SpendDeeds } from "./SpendDeeds"

interface Props {
  data: TrackerData
  state: BudgetState
  actions: BudgetActions
  onOpenProfile: () => void
  initialMonth?: string
}

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })

export function SpendTab({ data, initialMonth }: Props) {
  const { txs, overrides, accounts } = data
  const [scrub, setScrub] = useState<number | null>(null)
  const paceNow = useMemo(() => new Date(), [])
  const pace = useMemo(() => {
    if (txs === null) return null
    const y = paceNow.getFullYear()
    const m0 = paceNow.getMonth()
    const today = paceNow.getDate()
    const mine = cumulativeSpend(txs, overrides, y, m0, today)
    const usual = usualPace(txs, overrides, paceNow)
    const mm = `${y}-${String(m0 + 1).padStart(2, "0")}`
    const points = mine.map((total, i) => ({ day: `${mm}-${String(i + 1).padStart(2, "0")}`, total }))
    return { points, usual: usual ? usual.slice(0, today) : null }
  }, [txs, overrides, paceNow])

  if (txs === null) return <SpendSkeleton />

  const now = new Date()
  const month = monthKey(now)
  const monthName = now.toLocaleDateString(undefined, { month: "long" })
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate()
  const compare = sameDaysCompare(txs, now, (t) => (categoryOf(t, overrides) && Number(t.amount) > 0 ? Number(t.amount) : 0))
  const projected = monthPace(txs, overrides).projectedSpend
  const idx = scrub ?? (pace ? pace.points.length - 1 : 0)
  const scrubbed = pace && pace.points.length > 0 ? pace.points[idx].total : compare.thisMonth
  const gap = pace?.usual && pace.points.length > 0 ? pace.points[idx].total - pace.usual[idx] : null
  const biggest = txs.reduce((m, t) => (purchaseDate(t).slice(0, 7) === month && Number(t.amount) > m && categoryOf(t, overrides) ? Number(t.amount) : m), 0)
  const { recurring } = detectRecurring(txs, overrides)

  const relabel = (id: string, label: LabelId, applyToMerchant: boolean) => data.relabel({ id, label, applyToMerchant })
  return (
    <div className="space-y-ds-md">
      <section className="rounded-lg border border-line bg-card">
        <div aria-hidden="true" className="deed-band bg-secondary" />
        <div className="flex items-baseline justify-between gap-ds-sm px-5 pt-5">
          <h2 className="font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Spent · {monthName}</h2>
          <span className="font-body text-caption text-muted-foreground">{daysLeft} {daysLeft === 1 ? "day" : "days"} left</span>
        </div>
        <div className="space-y-ds-md px-5 pb-5 pt-ds-md">
          <p className="font-display text-[44px] font-black leading-none tabular-nums">{fmt(scrubbed)}</p>
          {gap === null ? (
            Math.abs(compare.delta) < 1 ? (
              <p className="font-body text-caption font-bold">Same as last month</p>
            ) : compare.delta > 0 ? (
              <p className="font-body text-caption font-bold text-primary"><span className="font-caption">{fmt(Math.abs(compare.delta))}</span> more than this time last month</p>
            ) : (
              <p className="font-body text-caption font-bold text-success"><span className="font-caption">{fmt(Math.abs(compare.delta))}</span> less than this time last month</p>
            )
          ) : (
            <p className="flex flex-wrap items-center gap-ds-xs font-body text-caption">
              <span className={`font-bold ${gap <= 0 ? "text-success" : "text-primary"}`}><span className="font-caption">{fmt(Math.abs(gap))}</span> {gap <= 0 ? "under" : "over"}</span>
              your usual pace{scrub !== null ? ` on ${shortDate(pace!.points[scrub].day)}` : ""}
            </p>
          )}
          {pace && pace.points.length > 1 ? (
            <LineChart points={pace.points} reference={pace.usual} height={130} onScrub={setScrub} ariaLabel="Spending this month against your usual pace" />
          ) : null}
          {pace?.usual ? (
            <p className="flex items-center gap-ds-xs font-body text-[11px] text-muted-foreground">
              <span aria-hidden="true" className="inline-block w-6 border-t-[3px] border-dashed border-line" />
              usual pace = your average of the last few full months
            </p>
          ) : (
            <p className="font-body text-[11px] text-muted-foreground">Usual pace appears once a full month of history has synced.</p>
          )}
          <p className="font-body text-caption text-muted-foreground">On pace for <span className="font-caption">{fmt(projected)}</span> this month</p>
        </div>
        <dl className="mx-5 grid grid-cols-3 gap-ds-sm border-t border-line-soft py-ds-md">
          {[
            ["Usual by now", pace?.usual ? fmt(pace.usual[pace.usual.length - 1]) : "–"],
            ["Per day", fmt(compare.thisMonth / Math.max(1, now.getDate()))],
            ["Biggest", fmt(biggest)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="font-body text-caption text-muted-foreground">{k}</dt>
              <dd className="font-caption text-[15px] tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <SpendDeeds initialMonth={initialMonth} txs={txs} overrides={overrides} accounts={accounts} onRelabel={relabel} />

      <NeedsALook txs={txs} overrides={overrides} onRelabel={relabel} />

      <DailySpend txs={txs} overrides={overrides} />

      {recurring.length > 0 ? (
        <section className="rounded-lg border border-line bg-card">
          <div aria-hidden="true" className="deed-band bg-[hsl(325.9_63.3%_52%)]" />
          <h2 className="px-5 pt-5 font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Repeats</h2>
          <ul className="divide-y divide-line-soft px-5 pb-ds-sm">
            {recurring.map((g) => (
              <li key={g.key} className="flex items-center justify-between gap-ds-sm py-ds-sm">
                <div className="min-w-0">
                  <p className="truncate font-label text-[14px]">{g.key}</p>
                  <p className="font-body text-caption text-muted-foreground"><span className="capitalize">{g.cadence}</span> · next {shortDate(g.nextExpected)}</p>
                </div>
                <span className="shrink-0 font-caption text-[15px] font-bold">{fmt2(g.avgAmount)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
