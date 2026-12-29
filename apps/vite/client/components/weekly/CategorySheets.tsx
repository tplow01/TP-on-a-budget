import { ChevronRight } from "lucide-react"
import { SPEND_GROUPS, type GroupId } from "../../lib/spendGroups"
import { average, setLimit, weekStartOf, type HistoryWeek, type WeeklyBudget } from "../../lib/weekly"
import { Sheet } from "../shared/Sheet"
import { Houses } from "./Houses"
import { AmountInput, button, groupName, label, money, shortDate } from "./ui"

interface Props {
  budget: WeeklyBudget
  history: HistoryWeek[]
  houses: Partial<Record<GroupId, number>>
  /** What has counted so far this week. */
  groupSpent: Record<GroupId, number>
  /** The open category, or null for the list of all eight. */
  group: GroupId | null
  onPick: (g: GroupId) => void
  onChange: (fn: (w: WeeklyBudget | undefined) => WeeklyBudget | undefined) => void
  onBack: () => void
}

export function CategorySheets({ budget, history, houses, groupSpent, group, onPick, onChange, onBack }: Props) {
  const usual = (id: GroupId) => average(history.map((w) => w.byGroup[id]))

  if (!group) {
    return (
      <Sheet title="Categories" back="Done" onBack={onBack}>
        <p className="mb-ds-sm text-center font-body text-caption text-muted-foreground">Weekly averages from your recent weeks. Tap one to set its limit.</p>
        <ul className="divide-y divide-line-soft border-t border-line-soft">
          {[...SPEND_GROUPS].sort((a, b) => (usual(b.id) ?? 0) - (usual(a.id) ?? 0)).map((g) => {
            const avg = usual(g.id)
            return (
              <li key={g.id}>
                <button type="button" onClick={() => onPick(g.id)} className="flex min-h-[64px] w-full items-center gap-ds-sm text-left">
                  <span className={`size-3 shrink-0 border border-line ${g.band}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-body text-row">{groupName(g)}</span>
                    <span className="block font-body text-caption tabular-nums text-muted-foreground">{budget.limits[g.id] ? `Limit ${money(budget.limits[g.id]!)}` : "No limit"}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-caption text-body font-bold tabular-nums">{avg === null ? "–" : money(avg)}</span>
                    <span className="block font-body text-caption text-muted-foreground">{avg === null ? "no average yet" : "average"}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4" strokeWidth={3} />
                </button>
              </li>
            )
          })}
        </ul>
      </Sheet>
    )
  }

  const meta = SPEND_GROUPS.find((g) => g.id === group)!
  const value = budget.limits[group] ?? 0
  const set = (n: number) => onChange((w) => w && setLimit(w, group, n, new Date()))
  const count = houses[group] ?? 0
  // Houses are judged against the limit the week began with.
  const thisWeek = weekStartOf(new Date())
  const began = budget.limitLog?.filter((e) => e.from <= thisWeek).pop()?.limits[group]
  const under = `Stay under ${money(value)}`
  const houseLine = began !== value
    ? began
      ? `This week still goes by ${money(began)}. ${money(value)} counts from Sunday.`
      : "Houses count from Sunday."
    : groupSpent[group] > value
      ? `Over ${money(value)} this week. A new week starts Sunday.`
      : count >= 5
        ? `Hotel. ${under} a week to keep it.`
        : count === 4
          ? `${under} this week for a hotel.`
          : count === 0
            ? `${under} this week for your first house.`
            : `${count} ${count === 1 ? "house" : "houses"} so far. ${under} this week for another.`
  const avg = usual(group)
  const spent = history.map((w) => w.byGroup[group])
  const top = Math.max(...spent, value, 1)
  const over = spent.filter((s) => s > value).length

  return (
    <Sheet title={groupName(meta)} plate={`${meta.band} ${meta.ink}`} back="Done" onBack={onBack}>
      {value ? (
        <div className="mb-ds-md text-center">
          <Houses count={count} large />
          <p className="mt-ds-xs text-balance font-body text-row tabular-nums">{houseLine}</p>
          <p className="text-balance font-body text-caption text-muted-foreground">Four houses, then a hotel. Going over loses one.</p>
        </div>
      ) : null}
      <p className={`mb-ds-sm text-center ${label} text-muted-foreground`}>Weekly limit</p>
      <AmountInput name={`Weekly limit for ${groupName(meta)}`} value={value} onChange={set} />
      {avg ? <button type="button" onClick={() => set(avg)} className={`${button} mt-ds-sm`}>Use my average, {money(avg)}</button> : null}
      {history.length ? (
        <>
          <h3 className={`mt-ds-lg ${label} text-muted-foreground`}>What you normally spend</h3>
          <div className="relative mt-ds-lg flex h-[110px] items-end gap-1 border-b border-line">
            {history.map((w) => (
              <div key={w.week} title={`Week of ${shortDate(w.week)}`} className="flex h-full flex-1 flex-col justify-end text-center">
                <span className="relative z-10 self-center bg-popover px-0.5 font-caption text-fine tabular-nums">{Math.round(w.byGroup[group])}</span>
                <span className={`block ${value && w.byGroup[group] > value ? "bar-over" : meta.band}`} style={{ height: `${(w.byGroup[group] / top) * 85}%` }} />
              </div>
            ))}
            {value ? <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-foreground" style={{ bottom: `${(value / top) * 85}%` }} /> : null}
          </div>
          <p className="mt-1 flex justify-between font-body text-caption text-muted-foreground"><span>{shortDate(history[0].week)}</span><span>Last week</span></p>
        </>
      ) : (
        <p className="mt-ds-md text-center font-body text-row text-muted-foreground">No average yet. It appears after two full weeks.</p>
      )}
      {value && history.length ? <p className="mt-ds-sm text-center font-body text-row tabular-nums">You went over {money(value)} in {over} of the last {history.length} {history.length === 1 ? "week" : "weeks"}.</p> : null}
      {value ? <button type="button" onClick={() => set(0)} className={`${button} mt-ds-sm`}>Remove limit</button> : null}
    </Sheet>
  )
}
