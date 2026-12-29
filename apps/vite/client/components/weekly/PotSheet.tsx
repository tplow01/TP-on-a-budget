import type { Week } from "../../lib/weekly"
import { fmt2 } from "../../lib/budget"
import { Sheet } from "../shared/Sheet"
import { money, shortDate } from "./ui"

const range = (week: string) => {
  const end = new Date(`${week}T12:00:00`)
  end.setDate(end.getDate() + 6)
  return `${shortDate(week)} – ${end.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
}

export function PotSheet({ weeks, current, saved, since, onClose }: { weeks: Week[]; current: Week; saved: number; since: string; onClose: () => void }) {
  const past = weeks.filter((w) => w.week < current.week).reverse()
  return (
    <Sheet title="Savings pot" plate="bg-success text-white" back="Close" onBack={onClose}>
      <p className="text-center font-display text-figure font-black leading-none tabular-nums">{money(saved)}</p>
      <p className="mt-ds-sm text-center font-body text-caption text-muted-foreground">Saved since {shortDate(since)}. Not moved in your bank.</p>
      {saved > 0 ? <p className="text-center font-body text-caption text-muted-foreground">Move it to your savings account to make it real.</p> : null}
      <div className="mb-ds-md" />
      {current.drawn > 0 ? <p className="mb-ds-md text-center font-body text-caption tabular-nums">{fmt2(current.drawn)} paid from savings this week</p> : null}
      {past.length === 0 ? (
        <p className="border-t border-line-soft pt-ds-md text-center font-body text-row text-muted-foreground">Your first week is still going. What you don't spend lands here on Sunday.</p>
      ) : (
        <ul className="divide-y divide-line-soft border-t border-line-soft">
          {past.map((w) => (
            <li key={w.week} className="flex min-h-[68px] items-center gap-ds-sm">
              <span className="min-w-0 flex-1">
                <span className="block font-body text-row">{range(w.week)}</span>
                <span className="block font-body text-caption tabular-nums text-muted-foreground">
                  {w.result < 0 ? "Went over: " : "Spent "}{fmt2(w.spent)} of {fmt2(w.goal - w.owedIn)}
                  {w.drawn > 0 ? ` · ${fmt2(w.drawn)} paid from savings` : ""}
                  {w.waiting ? " · Waiting for your bank" : w.result > w.added ? ` · ${fmt2(w.result - w.added)} paid back` : ""}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className={`block font-caption text-body font-bold tabular-nums ${w.added > 0 ? "text-success" : "text-muted-foreground"}`}>{w.added > 0 ? `+${fmt2(w.added)}` : fmt2(0)}</span>
                <span className="block font-body text-caption tabular-nums text-muted-foreground">pot {fmt2(w.pot)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
