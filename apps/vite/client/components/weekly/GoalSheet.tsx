import { useState } from "react"
import { goalAdvice, goalFor, plannedGoal, resetBudget, setGoal, type HistoryWeek, type Week, type WeeklyBudget } from "../../lib/weekly"
import type { CategoryOverrides, Txn } from "../../lib/transactions"
import { Sheet } from "../shared/Sheet"
import { button, label, money, Stepper } from "./ui"

interface Props {
  budget: WeeklyBudget
  current: Week
  weeks: Week[]
  history: HistoryWeek[]
  txs: Txn[]
  overrides: CategoryOverrides
  onChange: (fn: (w: WeeklyBudget | undefined) => WeeklyBudget | undefined) => void
  onClose: () => void
}

export function GoalSheet({ budget, current, weeks, history, txs, overrides, onChange, onClose }: Props) {
  const [confirm, setConfirm] = useState(false)
  const now = new Date()
  const planned = plannedGoal(budget, now)
  const advice = goalAdvice(budget, weeks, history, now)
  const left = current.available - current.spent
  const set = (n: number) => onChange((w) => w && setGoal(w, n, new Date()))
  const startOver = () => {
    if (!confirm) return setConfirm(true)
    onChange((w) => w && resetBudget(w, new Date(), txs, overrides))
    onClose()
  }
  return (
    <Sheet short title="Weekly goal" back="Done" onBack={onClose}>
      <Stepper value={planned} onChange={set} />
      <div aria-live="polite" className="mt-ds-md text-center font-body tabular-nums">
        <p className="text-row">
          {planned > goalFor(budget, current.week)
            ? `Starts Sunday. This week stays at ${money(current.goal)}.`
            : `This week: ${money(Math.abs(left))} ${left < 0 ? "over" : "left"}`}
        </p>
        {left < 0 && current.carried > 0 ? (
          <p className="text-caption text-muted-foreground">{money(current.carried)} to pay back, starting Sunday.</p>
        ) : current.owedIn > 0 ? (
          <p className="text-caption text-muted-foreground">That includes paying back {money(current.owedIn)}.</p>
        ) : null}
      </div>
      {advice !== null ? (
        <button type="button" onClick={() => set(advice)} className={`${button} mt-ds-md`}>Use my usual week, {money(advice)}</button>
      ) : null}
      <div className="mt-ds-lg border-t border-line-soft pt-ds-sm text-center">
        <button type="button" onClick={startOver} className={`min-h-[44px] w-full underline underline-offset-4 ${label} ${confirm ? "text-primary" : ""}`}>
          {confirm ? "Yes, clear savings and start over" : "Start over"}
        </button>
        <p className="font-body text-caption text-muted-foreground">Clears your savings pot and anything owed.</p>
      </div>
    </Sheet>
  )
}
