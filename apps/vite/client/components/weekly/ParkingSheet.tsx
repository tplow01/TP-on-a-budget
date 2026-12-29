import { useState } from "react"
import { fmt2 } from "../../lib/budget"
import { purchaseDate, type CategoryOverrides, type Txn } from "../../lib/transactions"
import { canUnpark, computeBudget, parkedPurchases, setMark, type Purchase, type WeeklyBudget } from "../../lib/weekly"
import { Sheet } from "../shared/Sheet"
import { money, shortDate } from "./ui"

interface Props {
  budget: WeeklyBudget
  txs: Txn[]
  overrides: CategoryOverrides
  onChange: (fn: (w: WeeklyBudget | undefined) => WeeklyBudget | undefined) => void
  onClose: () => void
}

const nameOf = (t: Txn) => t.merchant_name || t.name || "Unknown merchant"
const dayOf = (t: Txn) => new Date(`${purchaseDate(t)}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" })
const newest = (a: Purchase, b: Purchase) => purchaseDate(b.t).localeCompare(purchaseDate(a.t)) || a.t.transaction_id.localeCompare(b.t.transaction_id)
const small = "ds-button min-h-[44px] w-[92px] shrink-0 border border-line bg-card px-1 text-fine"
const heading = "card-title mb-ds-xs mt-ds-md"

/** Everything left out of the budget, with a way to count it again while its week is open. */
export function ParkingSheet({ budget, txs, overrides, onChange, onClose }: Props) {
  // Counted again while this sheet is open; each keeps its place so it can be parked again.
  const [counted, setCounted] = useState<{ p: Purchase; thisWeek: boolean }[]>([])
  const [touched, setTouched] = useState<string | null>(null)
  const now = new Date()
  const parked = parkedPurchases(budget, txs, overrides, now)
  const { current } = computeBudget(budget, txs, overrides, now)
  const still = new Set([...parked.week, ...parked.earlier].map((p) => p.t.transaction_id))
  const gone = counted.filter((c) => !still.has(c.p.t.transaction_id))
  const week = [...parked.week, ...gone.filter((c) => c.thisWeek).map((c) => c.p)].sort(newest)
  const earlier = [...parked.earlier, ...gone.filter((c) => !c.thisWeek).map((c) => c.p)].sort(newest)
  const left = current.available - current.spent

  const row = (p: Purchase, thisWeek: boolean) => {
    const id = p.t.transaction_id
    if (!still.has(id)) {
      const inThisWeek = current.rows.some((r) => r.t.transaction_id === id)
      return (
        <li key={id} className="flex min-h-[68px] items-center gap-ds-sm py-ds-xs">
          <p id={`counted-${id}`} className="min-w-0 flex-1 break-words font-body text-row tabular-nums">
            {nameOf(p.t)} counts again.
            {inThisWeek ? <strong className={`block ${left < 0 ? "text-primary" : ""}`}>{left < 0 ? `${fmt2(-left)} over this week` : `${fmt2(left)} left this week`}</strong> : null}
          </p>
          <button
            type="button"
            autoFocus
            aria-describedby={`counted-${id}`}
            onClick={() => {
              onChange((w) => w && setMark(w, txs, p.t, "out"))
              setCounted((c) => c.filter((x) => x.p.t.transaction_id !== id))
              setTouched(id)
            }}
            className={small}
          >
            Park it
          </button>
        </li>
      )
    }
    return (
      <li key={id} className="flex min-h-[68px] items-center gap-ds-sm py-ds-xs">
        <span className="min-w-0 flex-1">
          <span className="block break-words font-body text-row">{nameOf(p.t)}</span>
          <span className="block font-body text-caption text-muted-foreground">{thisWeek ? dayOf(p.t) : shortDate(purchaseDate(p.t))}</span>
        </span>
        <span className="shrink-0 font-caption text-row font-bold tabular-nums">{fmt2(Number(p.t.amount))}</span>
        {canUnpark(budget, p.t, now) ? (
          <button
            type="button"
            autoFocus={touched === id}
            aria-label={`Count it: ${nameOf(p.t)}`}
            onClick={() => {
              onChange((w) => w && setMark(w, txs, p.t, null))
              setCounted((c) => [...c.filter((x) => x.p.t.transaction_id !== id), { p, thisWeek }])
            }}
            className={small}
          >
            Count it
          </button>
        ) : null}
      </li>
    )
  }

  const list = "divide-y divide-line-soft border-t border-line-soft"

  return (
    <Sheet title="Free Parking" plate="bg-pink text-white" back="Close" onBack={onClose}>
      <div className="flex items-center gap-ds-md">
        <svg aria-hidden="true" viewBox="0 0 92 92" className="size-[92px] shrink-0">
          <rect x="1" y="1" width="90" height="90" className="fill-primary stroke-line" strokeWidth="1.5" />
          <path d="M33 72V21h17a15 15 0 0 1 0 30H33" fill="none" stroke="#fff" strokeWidth="10" />
        </svg>
        <div className="min-w-0">
          <p className="break-words font-display text-figure font-black leading-none tabular-nums">{money(parked.monthTotal)}</p>
          <p className="mt-0.5 font-body text-row">parked in {now.toLocaleDateString(undefined, { month: "long" })}</p>
          <p className="font-body text-caption text-muted-foreground">Not counted in any week</p>
        </div>
      </div>
      {week.length === 0 && earlier.length === 0 ? (
        <p className="mt-ds-md text-balance border-t border-line-soft pt-ds-md text-center font-body text-row text-muted-foreground">
          Nothing parked yet. To leave a one-off out of your week, open Purchases, tap it, then choose Park it.
        </p>
      ) : (
        <>
          <h3 className={heading}>This week</h3>
          {week.length ? <ul className={list}>{week.map((p) => row(p, true))}</ul> : <p className="border-t border-line-soft py-ds-sm font-body text-row text-muted-foreground">Nothing parked this week.</p>}
          {earlier.length ? (
            <>
              <h3 className={heading}>Earlier</h3>
              <ul className={list}>{earlier.map((p) => row(p, false))}</ul>
            </>
          ) : null}
        </>
      )}
      <p className="mt-ds-md text-center font-body text-caption text-muted-foreground">Everything here still shows in Spend.</p>
    </Sheet>
  )
}
