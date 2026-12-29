import { useState } from "react"
import { SPEND_GROUPS } from "../../lib/spendGroups"
import { average, partGoal, startBudget, suggestGoal, type HistoryWeek, type WeeklyBudget } from "../../lib/weekly"
import { groupName, money, primary, Stepper } from "./ui"

/** First visit: pick a weekly goal, and limits if you want them. */
export function Setup({ history, onStart }: { history: HistoryWeek[]; onStart: (b: WeeklyBudget) => void }) {
  const suggested = suggestGoal(history)
  const [goal, setGoal] = useState<number | null>(null)
  const [limits, setLimits] = useState<WeeklyBudget["limits"]>({})
  const amount = goal ?? suggested ?? 100
  const days = 7 - new Date().getDay()
  return (
    <div className="space-y-ds-md">
      <section className="border border-line bg-card">
        <div aria-hidden="true" className="deed-band bg-primary" />
        <div className="space-y-ds-md p-5">
          <h2 className="card-title">Your weekly goal</h2>
          <Stepper value={amount} onChange={setGoal} />
          <p className="font-body text-caption text-muted-foreground">
            {suggested ? "Suggested from your recent weeks, not counting bills." : "What you want to spend each week, not counting bills."}
          </p>
          {days < 7 ? <p className="font-body text-caption tabular-nums">{money(partGoal(amount, new Date()))} for the {days === 1 ? "last day" : `${days} days left`} this week.</p> : null}
        </div>
      </section>
      <section className="border border-line bg-card">
        <div aria-hidden="true" className="deed-band bg-secondary" />
        <div className="p-5">
          <h2 className="card-title flex justify-between">Limits <span className="font-body normal-case tracking-normal text-muted-foreground">Optional</span></h2>
          <ul className="divide-y divide-line-soft">
            {SPEND_GROUPS.map((g) => {
              const usual = average(history.map((w) => w.byGroup[g.id]))
              const set = limits[g.id]
              return (
                <li key={g.id} className="flex min-h-[64px] items-center gap-ds-sm">
                  <span className={`size-3 shrink-0 border border-line ${g.band}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-body text-row">{groupName(g)}</span>
                    <span className="block font-body text-caption tabular-nums text-muted-foreground">{usual === null ? "No average yet" : usual === 0 ? "You rarely spend here" : `You usually spend ${money(usual)}`}</span>
                  </span>
                  <button
                    type="button"
                    aria-pressed={Boolean(set)}
                    onClick={() => setLimits(({ [g.id]: had, ...rest }) => (had ? rest : { ...rest, [g.id]: usual || 20 }))}
                    className="min-h-[44px] w-[120px] border border-line font-label text-fine font-extrabold uppercase tracking-[0.08em] aria-pressed:bg-foreground aria-pressed:text-background"
                  >
                    {set ? `Limit ${money(set)}` : "Add limit"}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </section>
      <button type="button" onClick={() => onStart(startBudget(amount, limits, new Date()))} className={primary}>Start this week</button>
    </div>
  )
}
