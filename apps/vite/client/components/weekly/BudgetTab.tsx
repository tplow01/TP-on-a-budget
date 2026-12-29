import { AnimatePresence } from "framer-motion"
import { ChevronRight } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import type { BudgetActions, SyncStatus } from "../../hooks/useBudget"
import type { TrackerData } from "../../hooks/useTrackerData"
import type { BudgetState } from "../../lib/budget"
import { chanceCards, chanceNow } from "../../lib/chance"
import { SPEND_GROUPS, type GroupId } from "../../lib/spendGroups"
import { addWeeks, computeBudget, goalAdvice, goalFor, houseCounts, lastSynced, lockWeeks, parkedPurchases, plannedGoal, startHouses, weekPace, weekStartOf, weeklyHistory } from "../../lib/weekly"
import { SpendSkeleton } from "../tracker/Skeletons"
import { CategorySheets } from "./CategorySheets"
import { ChanceSheet } from "./ChanceSheet"
import { GoalSheet } from "./GoalSheet"
import { Houses } from "./Houses"
import { ParkingSheet } from "./ParkingSheet"
import { PotSheet } from "./PotSheet"
import { PurchasesSheet } from "./PurchasesSheet"
import { Setup } from "./Setup"
import { button, groupName, label, money, primary } from "./ui"
import { fmt, fmt2 } from "../../lib/budget"

interface Props {
  data: TrackerData
  state: BudgetState
  actions: BudgetActions
  status: SyncStatus
  onOpenProfile: () => void
}

type Open = "buys" | "goal" | "cats" | "pot" | "parking" | "chance" | null

/** Three to a row, so cents go from $1,000 up. */
const tileMoney = (n: number) => (Math.abs(n) >= 1000 ? fmt(Math.trunc(n)) : money(n))

function Tile({ band, title, figure, muted, caption, name, onClick }: { band: string; title: string; figure: string; muted?: string; caption: string; name: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={name} onClick={onClick} className="flex min-w-0 flex-col items-stretch border border-line bg-card text-center">
      <span aria-hidden="true" className={`deed-band block h-2.5 ${band} [@media(max-height:700px)]:h-2`} />
      <span className="pt-1.5 font-label text-fine font-extrabold uppercase tracking-[0.03em] [@media(max-height:700px)]:pt-0.5">{title}</span>
      <span className={`whitespace-nowrap font-display text-title font-black leading-[26px] tabular-nums ${muted ?? ""}`}>{figure}</span>
      <span className="pb-1 font-body text-caption text-muted-foreground [@media(max-height:700px)]:pb-0">{caption}</span>
    </button>
  )
}

export function BudgetTab({ data, state, actions, status, onOpenProfile }: Props) {
  const { txs, overrides, accounts, syncErrors, loaded } = data
  const budget = state.weekly
  const [open, setOpen] = useState<Open>(null)
  const [group, setGroup] = useState<GroupId | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const now = new Date()
  const history = useMemo(() => weeklyHistory(budget ?? null, txs ?? [], overrides, new Date()), [budget, txs, overrides])
  const syncedAt = lastSynced(accounts, syncErrors)

  // Never write before the cloud copy has been read, or this device could overwrite it.
  const safeToSave = status === "synced" || status === "saving" || status === "local"
  const { setWeekly } = actions
  useEffect(() => {
    if (!budget || !txs || !loaded || !safeToSave) return
    setWeekly((w) => w && lockWeeks(startHouses(w, new Date()), txs, overrides, syncedAt, new Date()))
  }, [budget, txs, overrides, syncedAt, loaded, safeToSave, setWeekly])

  if (txs === null || !loaded) return <SpendSkeleton />

  if (txs.length === 0) {
    return (
      <div className="space-y-ds-sm border border-dashed border-line p-5">
        <p className="card-title">{accounts.length ? "No purchases yet" : "Link a bank"}</p>
        <p className="font-body text-caption text-muted-foreground">Your weekly budget follows what your bank reports.</p>
        {accounts.length ? null : <button type="button" onClick={onOpenProfile} className={primary}>Link a bank</button>}
      </div>
    )
  }

  if (!budget) return <Setup history={history} onStart={(b) => setWeekly((w) => w ?? b)} />

  const { weeks, current, saved, groupSpent } = computeBudget(budget, txs, overrides, now)
  const left = current.available - current.spent
  const over = left < 0
  const daysLeft = 7 - now.getDay()
  const goal = goalFor(budget, current.week)
  const nextGoal = goalFor(budget, addWeeks(current.week, 1))
  const payback = nextGoal / 4
  const nextWeek = money(nextGoal - Math.min(current.carried, payback))
  const planned = plannedGoal(budget, now)
  const pace = weekPace(current, now, budget.startDay)
  const ahead = pace.ahead && !over
  const today = !over && pace.elapsed < 1 ? `${pace.elapsed * 100}%` : null
  const daily = daysLeft === 1 ? "That's for today, the last day of the week" : `About ${money(Math.floor(left / daysLeft))} a day until Saturday`
  const firstWeek = budget.startDay && weekStartOf(new Date(`${budget.startDay}T12:00:00`)) === current.week && current.goal < goal
  const limits = SPEND_GROUPS.filter((g) => budget.limits[g.id])
  const houses = houseCounts(budget, weeks)
  const parked = parkedPurchases(budget, txs, overrides, now)
  const drawn = chanceNow(budget, now)
  const cards = drawn ? [] : chanceCards({ budget, weeks, history, txs, overrides, now })
  const potNote = saved > 0 ? "not moved yet" : "each week"
  const parkNote = parked.week.length ? `${parked.week.length} left out` : "nothing left out"
  const chanceNote = drawn ? "this week's card" : cards.length ? "card waiting" : "next card Sunday"
  const big = over ? current.rows.filter((r) => r.counted >= goal * 0.4).sort((a, b) => b.counted - a.counted)[0] : undefined
  // Once a rise is on its way, stop asking.
  const advice = planned > goal ? null : goalAdvice(budget, weeks, history, now)
  const close = () => { setOpen(null); setGroup(null); setPicked(null) }

  return (
    <div className="space-y-ds-sm [@media(max-height:700px)]:space-y-ds-xs">
      <section className="border border-line bg-card">
        <div aria-hidden="true" className="deed-band h-3.5 bg-primary [@media(max-height:700px)]:h-2" />
        <div className="px-5 pb-ds-xs pt-ds-sm [@media(max-height:700px)]:pt-ds-xs">
          <h2 className="card-title">{over ? "Over this week by" : "Left to spend this week"}</h2>
          <p className={`mt-ds-xs font-display text-[clamp(48px,14vw,56px)] font-black leading-none tabular-nums [@media(max-height:700px)]:text-figure ${over ? "text-primary" : ""}`}>{money(Math.abs(left))}</p>
          <p className="mt-ds-xs font-body text-row tabular-nums">
            {ahead ? <span className="block font-bold">Spending faster than the week</span> : null}
            {over ? `Next week you'll have ${nextWeek}` : daily}
          </p>
          {over ? (
            current.carried > payback ? (
              <p className="font-body text-caption tabular-nums text-muted-foreground">{money(current.carried)} to pay back in all, up to {money(payback)} a week</p>
            ) : null
          ) : current.owedIn > 0 ? (
            <p className="font-body text-caption tabular-nums text-muted-foreground">
              Paying back {money(current.owedIn)} this week{current.later > 0 ? `, ${money(current.later)} still to go` : ""}
            </p>
          ) : null}
          {planned !== goal ? <p className="font-body text-caption tabular-nums text-muted-foreground">Goal is {money(planned)} from Sunday</p> : null}
          <div className={`relative ${today ? "mt-5" : "mt-ds-sm"}`}>
            <div className="h-3 border border-line bg-muted">
              <div className={`h-full ${over ? "bar-over" : ahead ? "bg-warning" : "bg-success"}`} style={{ width: `${Math.max(0, Math.min(100, (current.spent / current.available) * 100))}%` }} />
            </div>
            {today ? (
              <>
                <span aria-hidden="true" className="absolute -top-[3px] h-[18px] w-0.5 -translate-x-1/2 bg-foreground" style={{ left: today }} />
                {/* Above the bar, held inside its ends, so it never meets the figures below. */}
                <span aria-hidden="true" className="absolute bottom-full mb-[3px] -translate-x-1/2 font-body text-fine leading-none text-muted-foreground" style={{ left: `clamp(16px, ${today}, calc(100% - 16px))` }}>today</span>
              </>
            ) : null}
          </div>
          <p className="mt-1 flex justify-between font-body text-caption tabular-nums text-muted-foreground">
            <span>{money(current.spent)} spent</span>
            {current.drawn > 0 ? <span>{money(current.drawn)} from savings</span> : null}
            <span>{money(current.available)} {firstWeek ? "from today" : "this week"}</span>
          </p>
          {big ? (
            <button type="button" onClick={() => { setPicked(big.t.transaction_id); setOpen("buys") }} className={`${button} mt-ds-xs min-h-[44px]`}>
              <span className="truncate">Was {big.t.merchant_name || big.t.name || "it"} a one-off?</span>
            </button>
          ) : advice !== null ? (
            <button type="button" onClick={() => setOpen("goal")} className={`${button} mt-ds-xs min-h-[44px]`}>
              Your usual week is {money(advice)}. Change goal?
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-2 divide-x divide-line border-t border-line">
          <button type="button" onClick={() => setOpen("buys")} className={`min-h-[44px] ${label}`}>Purchases ({current.rows.length})</button>
          <button type="button" onClick={() => setOpen("goal")} className={`min-h-[44px] ${label}`}>Change goal</button>
        </div>
      </section>

      <section className="border border-line bg-card">
        <div aria-hidden="true" className="deed-band h-3.5 bg-secondary [@media(max-height:700px)]:h-2" />
        <div className="px-5 pb-ds-xs [@media(max-height:700px)]:pb-0">
          <div className="flex items-center justify-between gap-ds-sm">
            <h2 className="card-title">Limits</h2>
            <button type="button" onClick={() => setOpen("cats")} className="flex min-h-[44px] items-center gap-0.5 font-body text-caption text-muted-foreground">
              All categories <ChevronRight aria-hidden="true" className="size-3.5" strokeWidth={3} />
            </button>
          </div>
          {limits.length === 0 ? <p className="py-ds-sm font-body text-row text-muted-foreground">No limits yet. Add one for anything you want to watch.</p> : null}
          {limits.map((g) => {
            const max = budget.limits[g.id]!
            const used = groupSpent[g.id]
            return (
              <button type="button" key={g.id} onClick={() => setGroup(g.id)} className="block min-h-[44px] w-full text-left">
                <span className="mb-1 flex justify-between font-body text-row">
                  <span className="flex min-w-0 items-center gap-ds-xs">
                    {groupName(g)}
                    <Houses count={houses[g.id] ?? 0} />
                  </span>
                  <span className={`tabular-nums ${used > max ? "text-primary" : ""}`}>{used > max ? `${fmt2(used - max)} over` : `${fmt2(max - used)} left`}</span>
                </span>
                <span className="block h-2 bg-muted"><span className={`block h-full ${used > max ? "bar-over" : g.band}`} style={{ width: `${Math.max(0, Math.min(100, (used / max) * 100))}%` }} /></span>
              </button>
            )
          })}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-ds-xs">
        <Tile band="bg-success" title="Savings pot" figure={tileMoney(saved)} caption={potNote} name={`Savings pot, ${money(saved)}, ${potNote}`} onClick={() => setOpen("pot")} />
        <Tile band="bg-pink" title="Free Parking" figure={tileMoney(parked.weekTotal)} caption={parkNote} name={`Free Parking, ${money(parked.weekTotal)} this week, ${parkNote}`} onClick={() => setOpen("parking")} />
        <Tile band="bg-accent" title="Chance" figure="?" muted={drawn || !cards.length ? "text-muted-foreground" : "text-primary"} caption={chanceNote} name={`Chance, ${chanceNote}`} onClick={() => setOpen("chance")} />
      </div>

      <AnimatePresence>
        {open === "buys" ? <PurchasesSheet key="buys" initial={picked} budget={budget} txs={txs} overrides={overrides} onChange={setWeekly} onClose={close} /> : null}
        {open === "goal" ? <GoalSheet key="goal" budget={budget} current={current} weeks={weeks} history={history} txs={txs} overrides={overrides} onChange={setWeekly} onClose={close} /> : null}
        {open === "pot" ? <PotSheet key="pot" weeks={weeks} current={current} saved={saved} since={budget.start} onClose={close} /> : null}
        {open === "parking" ? <ParkingSheet key="parking" budget={budget} txs={txs} overrides={overrides} onChange={setWeekly} onClose={close} /> : null}
        {open === "chance" ? <ChanceSheet key="chance" budget={budget} cards={cards} safeToSave={safeToSave} onChange={setWeekly} onClose={close} /> : null}
        {open === "cats" || group ? (
          <CategorySheets key="cats" budget={budget} history={history} houses={houses} groupSpent={groupSpent} group={group} onPick={setGroup} onChange={setWeekly} onBack={() => (group ? setGroup(null) : close())} />
        ) : null}
      </AnimatePresence>
    </div>
  )
}
