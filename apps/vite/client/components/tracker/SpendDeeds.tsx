import { AnimatePresence, motion } from "framer-motion"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { fmt, fmt2 } from "../../lib/budget"
import type { LabelId } from "../../lib/labels"
import type { BankAccount } from "../../lib/plaid"
import { groupSummaries, placesIn, SPEND_GROUPS, spendMonths, type GroupId, type GroupSummary } from "../../lib/spendGroups"
import { labelOf, monthKey, type CategoryOverrides, type Txn } from "../../lib/transactions"
import { TxnRow } from "./TxnRow"

interface Props {
  txs: Txn[]
  overrides: CategoryOverrides
  accounts: BankAccount[]
  onRelabel: (id: string, label: LabelId, applyToMerchant: boolean) => void
  /** A month to open on, when arriving from the Total tab. */
  initialMonth?: string
}

const monthLong = (month: string) => new Date(`${month}-15T12:00:00`).toLocaleDateString(undefined, { month: "long" })
const monthShort = (month: string) => new Date(`${month}-15T12:00:00`).toLocaleDateString(undefined, { month: "short" })

function changeText(change: number | null, prev: string | undefined) {
  if (change === null || !prev) return null
  if (Math.abs(change) < 1) return `Same as ${monthShort(prev)}`
  return `${change > 0 ? "▲" : "▼"} ${fmt(Math.abs(change))} ${change > 0 ? "more" : "less"}`
}

const arrow = "flex size-12 items-center justify-center disabled:opacity-25"

/** The month's spending as eight title deeds. Tap one to see where it went, tap a place to see each purchase. */
export function SpendDeeds({ txs, overrides, accounts, onRelabel, initialMonth }: Props) {
  const now = new Date()
  const months = spendMonths(txs, now)
  const [picked, setPicked] = useState(() => initialMonth ?? monthKey(now))
  const section = useRef<HTMLElement>(null)
  // The chart above is always this month, so jump to the cards when asked for an earlier one.
  useEffect(() => {
    if (initialMonth && initialMonth !== monthKey(new Date())) section.current?.scrollIntoView()
  }, [initialMonth])
  const month = months.includes(picked) ? picked : months[months.length - 1]
  const i = months.indexOf(month)
  const prev = months[i - 1]
  const groups = groupSummaries(txs, month, now, overrides)
  const [open, setOpen] = useState<GroupId | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const openGroup = groups.find((g) => g.id === open)

  return (
    <section ref={section} aria-label="Spending by category" className="scroll-mt-24 space-y-ds-sm">
      <div className="flex items-center justify-between border border-line bg-popover">
        <button type="button" aria-label="Previous month" disabled={i <= 0} onClick={() => setPicked(months[i - 1])} className={arrow}>
          <ChevronLeft className="size-5" strokeWidth={2.5} />
        </button>
        <h2 aria-live="polite" className="text-center font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">
          {monthLong(month)} <span className="font-caption text-muted-foreground">· {fmt(groups.reduce((s, g) => s + g.total, 0))}</span>
        </h2>
        <button type="button" aria-label="Next month" disabled={i >= months.length - 1} onClick={() => setPicked(months[i + 1])} className={arrow}>
          <ChevronRight className="size-5" strokeWidth={2.5} />
        </button>
      </div>

      <ul className="grid grid-cols-2 gap-ds-sm">
        {groups.map((g) => {
          const meta = SPEND_GROUPS.find((m) => m.id === g.id)!
          const toSort = g.rows.filter((t) => labelOf(t, overrides) === "unsorted").length
          return (
            <li key={g.id} className="flex">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={(e) => { opener.current = e.currentTarget; setOpen(g.id) }}
                className="flex w-full flex-col items-stretch border border-line bg-card text-center"
              >
                <span aria-hidden="true" className={`deed-band w-full ${meta.band}`} />
                <span className="flex min-h-[112px] flex-1 flex-col items-center justify-between gap-1 px-ds-xs py-ds-sm">
                  <span className="font-label text-[12px] font-extrabold uppercase leading-tight tracking-[0.06em]">{meta.name}</span>
                  <span className="font-display text-[28px] font-black leading-none tabular-nums">{fmt(g.total)}</span>
                  <span className="font-body text-[11px] text-muted-foreground">
                    {toSort > 0 ? `${toSort} to sort` : (changeText(g.change, prev) ?? `${g.rows.length} ${g.rows.length === 1 ? "purchase" : "purchases"}`)}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <AnimatePresence onExitComplete={() => opener.current?.focus()}>
        {openGroup ? (
          <Deed key={openGroup.id} group={openGroup} month={month} prev={prev} overrides={overrides} accounts={accounts} onRelabel={onRelabel} onClose={() => setOpen(null)} />
        ) : null}
      </AnimatePresence>
    </section>
  )
}

function Deed({ group, month, prev, overrides, accounts, onRelabel, onClose }: Omit<Props, "txs"> & { group: GroupSummary; month: string; prev: string | undefined; onClose: () => void }) {
  const meta = SPEND_GROUPS.find((m) => m.id === group.id)!
  const [placeKey, setPlaceKey] = useState<string | null>(null)
  const places = placesIn(group.rows)
  // A relabel can move the last purchase of a place out of this category; fall back to the list.
  const place = places.find((p) => p.key === placeKey) ?? null
  const back = () => (place ? setPlaceKey(null) : onClose())
  const sheet = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    sheet.current?.focus()
    scroller.current?.scrollTo(0, 0)
  }, [place?.key])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && back()
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  })

  const rows = place ? place.rows : group.rows
  const total = place ? place.total : group.total
  const change = changeText(group.change, prev)
  // A running month is compared with the same days of the one before; a finished month with all of it.
  const against = change && prev && !change.startsWith("Same") ? ` than ${month === monthKey(new Date()) ? "by this day in " : "in "}${monthLong(prev)}` : ""
  const count = `${rows.length} ${rows.length === 1 ? "purchase" : "purchases"}`

  return (
    <motion.div
      ref={sheet}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={place ? place.name : meta.name}
      className="fixed inset-0 z-[45] flex flex-col bg-background outline-none focus-visible:outline-none"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Only the deed scrolls; the button has its own bar, so nothing shows below it. */}
      <div ref={scroller} className="flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col px-ds-md pb-ds-md pt-[calc(env(safe-area-inset-top)+12px)]">
        <div className="flex-1 border border-line bg-popover p-ds-sm">
          <header className={`border border-line px-ds-sm py-ds-md text-center ${meta.band} ${meta.ink}`}>
            <p className="font-label text-[11px] font-bold uppercase tracking-[0.2em]">{place ? meta.name : `${monthLong(month)}`}</p>
            <h2 className="break-words font-label text-[22px] font-extrabold uppercase tracking-[0.06em]">{place ? place.name : meta.name}</h2>
          </header>
          <p className="pt-ds-lg text-center font-display text-[52px] font-black leading-none tabular-nums">{fmt(total)}</p>
          <p className="pb-ds-md pt-ds-sm text-center font-body text-caption text-muted-foreground">
            {place || !change ? count : `${change}${against} · ${count}`}
          </p>

          {rows.length === 0 ? (
            <p className="border-t border-line-soft py-ds-lg text-center font-body text-[14px] text-muted-foreground">Nothing spent here in {monthLong(month)}.</p>
          ) : place ? (
            <ul className="divide-y divide-line-soft border-t border-line-soft">
              {place.rows.map((t) => (
                <TxnRow key={t.transaction_id} t={t} account={accounts.find((a) => a.account_id === t.account_id)} label={labelOf(t, overrides)} onRelabel={onRelabel} />
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-line-soft border-t border-line-soft">
              {places.map((p) => (
                <li key={p.key}>
                  <button type="button" onClick={() => setPlaceKey(p.key)} className="flex min-h-[60px] w-full items-center gap-ds-sm px-ds-xs py-ds-sm text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-body text-[15px]">{p.name}</span>
                      <span className="block font-body text-caption text-muted-foreground">{p.rows.length} {p.rows.length === 1 ? "purchase" : "purchases"}</span>
                    </span>
                    <span className="shrink-0 font-caption text-[15px] font-bold tabular-nums">{fmt2(p.total)}</span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={3} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        </div>
      </div>
      <div className="border-t border-line bg-popover px-ds-md pb-[calc(env(safe-area-inset-bottom)+12px)] pt-ds-sm">
        <div className="mx-auto w-full max-w-[448px]">
          <button type="button" onClick={back} className="flex min-h-[52px] w-full items-center justify-center gap-ds-xs border border-line bg-card font-label text-[13px] font-extrabold uppercase tracking-[0.08em]">
          {place ? <><ChevronLeft className="size-4" strokeWidth={3} /> Back to {meta.name}</> : <><X className="size-4" strokeWidth={3} /> Close</>}
        </button>
        </div>
      </div>
    </motion.div>
  )
}
