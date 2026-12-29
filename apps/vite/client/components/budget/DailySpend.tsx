import { useMemo, useState } from "react"
import { ChevronDown, ChevronLeft, ChevronRight, Receipt } from "lucide-react"
import { fmt } from "../../lib/budget"
import { stepDate, type View } from "../../lib/dayStep"
import { groupOf, signed } from "../../lib/spendGroups"
import { labelOf, purchaseDate, spendAmount, type CategoryOverrides, type Txn } from "../../lib/transactions"
import { LabelIcon } from "./icons"

const DAYS_FETCHED = 180
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const startOfWeek = (d: Date) => {
  const s = startOfDay(d)
  s.setDate(s.getDate() - s.getDay())
  return s
}
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)

/** Real spend for one date, net of refunds, and the transactions behind it. */
function spendOn(txs: Txn[], date: Date, overrides: CategoryOverrides) {
  const key = iso(date)
  const rows = txs.filter((t) => purchaseDate(t) === key)
  const spends = rows
    .map((t) => ({ t, amt: spendAmount(t, overrides), label: labelOf(t, overrides) ?? ("unsorted" as const) }))
    .filter((r) => r.amt !== 0)
  const total = spends.reduce((s, r) => s + r.amt, 0)
  return { total, spends }
}

export function DailySpend({ txs, overrides }: { txs: Txn[]; overrides: CategoryOverrides }) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>("day")
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()))

  const today = startOfDay(new Date())
  const minDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - DAYS_FETCHED)

  const step = (dir: 1 | -1) => setAnchor(stepDate(anchor, view, dir, today))

  const periodStart = view === "day" ? anchor : view === "week" ? startOfWeek(anchor) : startOfMonth(anchor)
  const canGoBack = periodStart > minDate
  const canGoForward = view === "day" ? anchor < today : view === "week" ? startOfWeek(today) > startOfWeek(anchor) : startOfMonth(today) > startOfMonth(anchor)

  const goToDay = (d: Date) => {
    setAnchor(startOfDay(d))
    setView("day")
  }

  const dayData = useMemo(() => spendOn(txs, anchor, overrides), [txs, anchor, overrides])

  const weekDays = useMemo(() => {
    const start = startOfWeek(anchor)
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start)
      d.setDate(d.getDate() + i)
      return { date: d, ...spendOn(txs, d, overrides) }
    })
  }, [txs, anchor, overrides])
  const weekTotal = weekDays.reduce((s, d) => s + d.total, 0)
  const weekMax = Math.max(...weekDays.map((d) => d.total), 1)

  const monthCells = useMemo(() => {
    const first = startOfMonth(anchor)
    const gridStart = startOfWeek(first)
    // Only as many weeks as the month touches.
    const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
    return Array.from({ length: Math.ceil((first.getDay() + days) / 7) * 7 }, (_, i) => {
      const d = new Date(gridStart)
      d.setDate(d.getDate() + i)
      const { total } = spendOn(txs, d, overrides)
      return { date: d, total, inMonth: d.getMonth() === anchor.getMonth() }
    })
  }, [txs, anchor, overrides])
  const monthTotal = monthCells.filter((c) => c.inMonth).reduce((s, c) => s + c.total, 0)
  const monthMax = Math.max(...monthCells.map((c) => c.total), 1)

  const periodLabel =
    view === "day"
      ? anchor.getTime() === today.getTime()
        ? "Today"
        : anchor.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
      : view === "week"
        ? `${startOfWeek(anchor).toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${new Date(startOfWeek(anchor).getTime() + 6 * 86400000).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
        : anchor.toLocaleDateString(undefined, { month: "long", year: "numeric" })

  if (txs === null) return null
  if (txs.length === 0) return null

  return (
    <section className=" border border-line bg-card">
      <div aria-hidden="true" className="deed-band bg-success" />
      <h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[64px] w-full items-center justify-between gap-ds-sm px-5 text-left">
          <span className="card-title">Day by day</span>
          <ChevronDown aria-hidden="true" data-open={open} className="size-5 shrink-0 data-[open=true]:rotate-180" strokeWidth={2.5} />
        </button>
      </h2>
      {open ? (
      <>
        <div className="flex justify-end px-5">
          <div className="flex gap-1">
            {(["day", "week", "month"] as View[]).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className="min-h-11 min-w-11 px-2 font-label text-caption capitalize text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-ds-sm px-ds-md pt-ds-sm">
          <button type="button" aria-label="Previous" disabled={!canGoBack} onClick={() => step(-1)} className="flex size-11 items-center justify-center text-foreground disabled:opacity-30">
            <ChevronLeft className="size-5" strokeWidth={2.5} />
          </button>
          <div className="text-center">
            <p className="font-label text-row">{periodLabel}</p>
            {anchor.getTime() !== today.getTime() || view !== "day" ? (
              <button type="button" onClick={() => goToDay(today)} className="min-h-11 px-ds-sm font-body text-caption text-muted-foreground underline">
                Jump to today
              </button>
            ) : null}
          </div>
          <button type="button" aria-label="Next" disabled={!canGoForward} onClick={() => step(1)} className="flex size-11 items-center justify-center text-foreground disabled:opacity-30">
            <ChevronRight className="size-5" strokeWidth={2.5} />
          </button>
        </div>

        {view === "day" ? (
          <div className="px-5 pb-5 pt-ds-sm">
            <p className="font-display text-amount font-black leading-none tabular-nums">{signed(dayData.total)}</p>
            {dayData.spends.length === 0 ? (
              <p className="mt-ds-sm font-body text-row text-muted-foreground">Nothing spent this day.</p>
            ) : (
              <ul className="mt-ds-sm divide-y divide-line-soft">
                {dayData.spends.map(({ t, amt, label }) => (
                  <li key={t.transaction_id} className="flex items-center gap-ds-sm py-ds-xs">
                    <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${groupOf(label).band}`} />
                    <LabelIcon label={label} className="size-5 shrink-0 text-muted-foreground" />
                    <p className="min-w-0 flex-1 truncate font-body text-row">
                      {t.merchant_name || t.name || "Unknown merchant"}
                      {amt < 0 ? <span className="block text-caption text-muted-foreground">Refund</span> : null}
                    </p>
                    <p className="shrink-0 font-caption text-row font-bold tabular-nums">{signed(amt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {view === "week" ? (
          <div className="px-5 pb-5 pt-ds-sm">
            <p className="font-display text-amount font-black leading-none tabular-nums">{signed(weekTotal)}</p>
            <div className="mt-ds-md flex items-end justify-between gap-ds-xs">
              {weekDays.map((d, i) => (
                <button key={i} type="button" disabled={d.date > today} onClick={() => goToDay(d.date)} className="flex flex-1 flex-col items-center gap-ds-xs disabled:opacity-30">
                  <div className="flex h-20 w-full flex-col justify-end overflow-hidden bg-muted">
                    <div data-today={d.date.getTime() === today.getTime()} className="w-full bg-secondary data-[today=true]:bg-primary" style={{ height: `${Math.max(4, (d.total / weekMax) * 100)}%` }} />
                  </div>
                  <p className="font-body text-fine text-muted-foreground">{d.date.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2)}</p>
                  <p className="font-caption text-fine font-bold tabular-nums">{d.total !== 0 ? signed(d.total, fmt) : "—"}</p>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {view === "month" ? (
          <div className="px-ds-sm pb-5 pt-ds-sm">
            <p className="font-display text-amount font-black leading-none tabular-nums">{signed(monthTotal)}</p>
            <div className="mt-ds-md grid grid-cols-7 gap-0.5">
              {["S", "M", "T", "W", "T", "F", "S"].map((w, i) => (
                <p key={i} className="text-center font-body text-fine text-muted-foreground">{w}</p>
              ))}
              {monthCells.map((c, i) => {
                const intensity = Math.max(0, c.total) / monthMax
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={c.date > today}
                    onClick={() => goToDay(c.date)}
                    data-in-month={c.inMonth}
                    data-today={c.date.getTime() === today.getTime()}
                    className="flex aspect-square flex-col items-center justify-center border border-transparent font-body text-fine disabled:opacity-30 data-[in-month=false]:opacity-30 data-[today=true]:border-foreground"
                    style={{ backgroundColor: c.total > 0 ? `color-mix(in srgb, var(--primary) ${Math.round(15 + intensity * 70)}%, var(--card))` : undefined }}
                 
                  >
                    <span className="font-bold">{c.date.getDate()}</span>
                    {c.total !== 0 ? <span className="font-caption text-fine tabular-nums">{signed(c.total, fmt)}</span> : null}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        <p className="flex items-center gap-1.5 border-t border-line-soft mx-5 py-ds-md font-body text-caption text-muted-foreground">
          <Receipt className="size-3.5" strokeWidth={2.5} />
          Only covers the last {DAYS_FETCHED} days of bank history.
        </p>
      </>
      ) : null}
    </section>
  )
}
