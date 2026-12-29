import { ChevronLeft, ChevronRight } from "lucide-react"
import { useState } from "react"
import { fmt } from "../../lib/budget"
import { spendMonths } from "../../lib/spendGroups"
import { actualByCategory, incomeTxns, monthKey, type CategoryOverrides, type Txn } from "../../lib/transactions"

interface Props {
  txs: Txn[]
  overrides: CategoryOverrides
  /** Opens the Income or Spend tab on the month being shown. */
  onShow: (tab: "income" | "spend", month: string) => void
}

const arrow = "flex size-12 items-center justify-center disabled:opacity-25"

/** What came in, what went out and the difference, one month at a time. */
export function MonthCard({ txs, overrides, onShow }: Props) {
  const current = monthKey(new Date())
  const months = spendMonths(txs, new Date())
  const [picked, setPicked] = useState(current)
  const i = Math.max(0, months.indexOf(picked))
  const month = months[i]
  const name = new Date(`${month}-15T12:00:00`).toLocaleDateString(undefined, { month: "long" })
  const cameIn = incomeTxns(txs, month).reduce((s, e) => s + e.amount, 0)
  const wentOut = Object.values(actualByCategory(txs, month, overrides)).reduce((a, b) => a + b, 0)
  const net = Math.round(cameIn - wentOut)
  const partly = !txs.some((t) => t.date <= `${month}-01`)

  return (
    <section aria-label="Money in and out by month" className="rounded-lg border border-line bg-card">
      <div aria-hidden="true" className="deed-band bg-accent" />
      <div className="flex items-center justify-between border-b border-line-soft">
        <button type="button" aria-label="Previous month" disabled={i <= 0} onClick={() => setPicked(months[i - 1])} className={arrow}>
          <ChevronLeft className="size-5" strokeWidth={2.5} />
        </button>
        <h3 aria-live="polite" className="font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">{name}</h3>
        <button type="button" aria-label="Next month" disabled={i >= months.length - 1} onClick={() => setPicked(months[i + 1])} className={arrow}>
          <ChevronRight className="size-5" strokeWidth={2.5} />
        </button>
      </div>
      <div className="py-ds-md text-center">
        <p data-negative={net < 0} className="font-display text-[42px] font-black leading-none tabular-nums text-success data-[negative=true]:text-primary">
          {net < 0 ? "−" : "+"}{fmt(Math.abs(net))}
        </p>
        <p className="pt-ds-xs font-body text-caption text-muted-foreground">
          {net < 0 ? "more out than in" : "more in than out"}{month === current ? " so far" : ""}{partly ? " · month only partly synced" : ""}
        </p>
      </div>
      <div className="grid grid-cols-2 divide-x divide-line border-t border-line">
        {([["income", "Came in", cameIn], ["spend", "Went out", wentOut]] as const).map(([tab, label, value]) => (
          <button key={tab} type="button" onClick={() => onShow(tab, month)} className="flex min-h-[72px] flex-col items-center justify-center gap-1">
            <span className="flex items-center gap-0.5 font-body text-caption text-muted-foreground">{label}<ChevronRight aria-hidden="true" className="size-3.5" strokeWidth={3} /></span>
            <span className="font-display text-[24px] font-black leading-none tabular-nums">{fmt(value)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
