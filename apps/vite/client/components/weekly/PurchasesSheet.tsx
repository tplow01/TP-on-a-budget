import { ChevronRight } from "lucide-react"
import { useState } from "react"
import { fmt2 } from "../../lib/budget"
import { labelOf, purchaseDate, type CategoryOverrides, type Txn } from "../../lib/transactions"
import { addWeeks, computeBudget, setMark, type MarkKind, type Purchase, type WeeklyBudget } from "../../lib/weekly"
import { LabelIcon } from "../budget/icons"
import { Sheet } from "../shared/Sheet"
import { button } from "./ui"

interface Props {
  budget: WeeklyBudget
  txs: Txn[]
  overrides: CategoryOverrides
  /** A purchase to open straight away. */
  initial?: string | null
  onChange: (fn: (w: WeeklyBudget | undefined) => WeeklyBudget | undefined) => void
  onClose: () => void
}

const nameOf = (t: Txn) => t.merchant_name || t.name || "Unknown merchant"
const dayOf = (t: Txn) => new Date(`${purchaseDate(t)}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" })

function status(r: Purchase) {
  if (Number(r.t.amount) < 0) return "Refund"
  if (r.mark === "out") return "In Free Parking"
  if (r.mark === "saved") return r.counted > 0 ? `${fmt2(r.drawn)} from savings, ${fmt2(r.counted)} counts` : "Paid from savings"
  return null
}

/** This week's purchases (and last week's while it is still open); tap one to keep it out of the budget. */
export function PurchasesSheet({ budget, txs, overrides, initial = null, onChange, onClose }: Props) {
  const [picked, setPicked] = useState<string | null>(initial)
  const now = new Date()
  const { weeks, current, saved } = computeBudget(budget, txs, overrides, now)
  const last = weeks.find((w) => w.week === addWeeks(current.week, -1) && !w.locked)
  const row = [...current.rows, ...current.bills, ...(last?.rows ?? [])].find((r) => r.t.transaction_id === picked)

  if (row) {
    const amount = Number(row.t.amount)
    const bill = current.bills.includes(row)
    // What the pot would really cover for this one.
    const trial = computeBudget(setMark(budget, txs, row.t, "saved"), txs, overrides, now)
    const covers = trial.weeks.flatMap((w) => w.rows).find((r) => r.t.transaction_id === picked)?.drawn ?? 0
    const mark = (kind: MarkKind | null) => { onChange((w) => w && setMark(w, txs, row.t, kind)); setPicked(null) }
    return (
      <Sheet title={nameOf(row.t)} back="Back" onBack={() => setPicked(null)}>
        <p className="text-center font-display text-figure font-black leading-none tabular-nums">{fmt2(amount)}</p>
        <p className="my-ds-md text-center font-body text-row tabular-nums text-muted-foreground">{bill ? "A bill, not counted" : status(row) ?? "Counting towards your week"}</p>
        <div className="space-y-ds-sm">
          {bill ? (
            <button type="button" onClick={() => mark("in")} className={button}>Count it</button>
          ) : amount < 0 ? null : row.mark === "in" ? (
            <button type="button" onClick={() => mark(null)} className={button}>Treat as a bill again</button>
          ) : row.mark ? (
            <button type="button" onClick={() => mark(null)} className={button}>Count it again</button>
          ) : (
            <>
              <button type="button" onClick={() => mark("out")} className={button}>Park it (don't count it)</button>
              <button type="button" disabled={covers <= 0} onClick={() => mark("saved")} className={button}>
                {covers <= 0 ? "Nothing in savings yet" : `Pay ${fmt2(covers)} from savings`}
              </button>
              {covers > 0 ? (
                <p className="text-center font-body text-caption tabular-nums text-muted-foreground">
                  Savings pot: {fmt2(saved)}{covers < amount ? `. ${fmt2(amount - covers)} still counts` : ""}
                </p>
              ) : null}
            </>
          )}
        </div>
        <p className="mt-ds-md text-center font-body text-caption text-muted-foreground">It still shows in Spend either way.</p>
      </Sheet>
    )
  }

  const list = (title: string, rows: Purchase[], bills = false) => (
    <>
      <h3 className="mt-ds-md font-label text-label text-muted-foreground">{title}</h3>
      {rows.length === 0 ? <p className="py-ds-md font-body text-row text-muted-foreground">No purchases yet.</p> : null}
      <ul className="divide-y divide-line-soft border-t border-line-soft">
        {rows.map((r) => (
          <li key={r.t.transaction_id}>
            <button type="button" onClick={() => setPicked(r.t.transaction_id)} className="flex min-h-[64px] w-full items-center gap-ds-sm text-left">
              <LabelIcon label={labelOf(r.t, overrides) ?? "unsorted"} className="size-6 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-body text-row">{nameOf(r.t)}</span>
                <span className="block font-body text-caption tabular-nums text-muted-foreground">{status(r) ?? `${dayOf(r.t)}${r.t.pending ? " · Pending" : ""}`}</span>
              </span>
              <span className={`shrink-0 font-caption text-row tabular-nums ${bills ? "text-muted-foreground" : r.counted === 0 ? "text-muted-foreground line-through" : ""}`}>{fmt2(Number(r.t.amount))}</span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={3} />
            </button>
          </li>
        ))}
      </ul>
    </>
  )

  return (
    <Sheet title="Purchases" back="Close" onBack={onClose}>
      <p className="text-center font-body text-caption text-muted-foreground">Tap a purchase to keep it out of your budget. Bills are already left out.</p>
      {list("This week", current.rows)}
      {current.bills.length ? list("Bills, not counted", current.bills, true) : null}
      {last ? list("Last week", last.rows) : null}
    </Sheet>
  )
}
