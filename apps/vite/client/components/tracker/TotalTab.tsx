import { AnimatePresence } from "framer-motion"
import { useMemo, useState } from "react"
import type { BudgetActions } from "../../hooks/useBudget"
import type { TrackerData } from "../../hooks/useTrackerData"
import { fmt, fmt2, type BudgetState } from "../../lib/budget"
import type { BankAccount } from "../../lib/plaid"
import { balanceOn, bucketOf, historySeries, signedBalance, totalOf, type Bucket, type ManualAccount } from "../../lib/networth"
import { CountUp } from "../budget/CountUp"
import { AccountDetail } from "./AccountDetail"
import { LensTiles } from "./LensTiles"
import { LineChart } from "./LineChart"
import { MonthCard } from "./MonthCard"
import { FlowSkeleton, TotalSkeleton } from "./Skeletons"

interface Props {
  data: TrackerData
  state: BudgetState
  actions: BudgetActions
  onOpenProfile: () => void
  onShow: (tab: "income" | "spend", month: string) => void
}

const manualType = (m: ManualAccount) => (m.type === "investment" ? "investment" : m.type === "credit" ? "credit" : "other")

const BUCKETS: Array<{ id: Bucket; label: string }> = [
  { id: "cash", label: "Cash" },
  { id: "investments", label: "Investments" },
  { id: "credit", label: "Credit" },
]

const RANGES = [
  { id: "1W", days: 7 },
  { id: "1M", days: 30 },
  { id: "3M", days: 90 },
  { id: "6M", days: 180 },
  { id: "1Y", days: 365 },
] as const
type RangeId = (typeof RANGES)[number]["id"]

const BUCKET_DOT: Record<Bucket, string> = { cash: "bg-warning", investments: "bg-success", credit: "bg-primary" }

function Pill({ value, pct }: { value: number; pct: number | null }) {
  const up = value >= 0
  return (
    <span className={`font-caption text-[11px] ${up ? "text-success" : "text-primary"}`}>
      {up ? "▲" : "▼"} {pct === null ? fmt(Math.abs(value)) : `${Math.abs(pct).toFixed(1)}%`}
    </span>
  )
}

export function TotalTab({ data, onOpenProfile, onShow }: Props) {
  const { txs, overrides, accounts, manual, snapshots, loaded } = data
  const [open, setOpen] = useState<BankAccount | ManualAccount | null>(null)
  const { total, byBucket } = totalOf(accounts, manual)
  const manualTotal = totalOf([], manual).total
  const linked = new Set(accounts.map((a) => a.account_id))
  const liveSnaps = snapshots.filter((s) => linked.has(s.account_id))
  const [range, setRange] = useState<RangeId>("3M")
  const [scrub, setScrub] = useState<number | null>(null)
  const full = useMemo(() => historySeries(accounts, txs ?? [], liveSnaps, manualTotal), [accounts, txs, liveSnaps, manualTotal])
  // Only offer ranges the history can fill, plus the next one up so there is always a way to see "everything".
  const offered = RANGES.filter((r, i) => r.days <= full.length || (i > 0 && RANGES[i - 1].days <= full.length))
  const active = offered.find((r) => r.id === range) ?? offered[offered.length - 1] ?? RANGES[0]
  const series = useMemo(() => full.slice(-active.days), [full, active.days])
  const firstReal = liveSnaps.reduce((m, sn) => (sn.day < m ? sn.day : m), "9999-99-99")
  const estimatedBefore = firstReal === "9999-99-99" ? undefined : firstReal
  const shownIdx = scrub ?? series.length - 1
  const shown = series[shownIdx]?.total ?? total
  const delta = series.length > 1 ? shown - series[0].total : null
  const lows = series.map((p) => p.total)
  const startDay = series[0]?.day
  const change = (a: BankAccount) => {
    if (!startDay) return null
    const was = balanceOn(a, startDay, txs ?? [], liveSnaps)
    const now = signedBalance(a.type, a.current, a.available)
    return { value: now - was, pct: was !== 0 ? ((now - was) / Math.abs(was)) * 100 : null }
  }

  const list = txs ?? []
  const empty = accounts.length === 0 && manual.length === 0

  const bankRows = (b: Bucket) => accounts.filter((a) => bucketOf(a.type) === b)
  const manualRows = (b: Bucket) => manual.filter((m) => bucketOf(manualType(m)) === b)

  if (empty && !loaded) return <TotalSkeleton />

  if (empty) {
    return (
      <div className="space-y-ds-md">
        <div className="space-y-ds-sm rounded-lg border border-dashed border-line p-5">
          <p className="font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Link a bank</p>
          <p className="font-body text-caption text-muted-foreground">Nothing linked yet. Link a bank to see your balances, spending and income here.</p>
          <button type="button" onClick={onOpenProfile} className="ds-button ds-button-primary min-h-[56px] w-full border border-line">Link a bank</button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-ds-md">
      {/* The total is the headline: its own card, the biggest thing on the screen. */}
      <section className="rounded-lg border border-line bg-card text-center">
        <div aria-hidden="true" className="deed-band bg-primary" />
        <div className="px-5 pb-ds-lg pt-ds-md">
          <h2 className="font-label text-[15px] font-extrabold uppercase tracking-[0.06em] text-muted-foreground">My total</h2>
          <p className="mt-ds-sm font-display text-[clamp(48px,15vw,68px)] font-black leading-none tabular-nums">
            <CountUp id="total" value={total} format={fmt} />
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-card">
        <div aria-hidden="true" className="deed-band bg-secondary" />
        <div className="space-y-ds-md p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-ds-sm">
            <h3 className="font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Over time</h3>
            {delta === null ? (
              <p className="font-body text-caption text-muted-foreground">No history yet</p>
            ) : scrub !== null ? (
              <p className="font-caption text-[15px] tabular-nums">{fmt(shown)}</p>
            ) : (
              <p data-negative={delta < 0} className="font-body text-caption data-[negative=true]:text-primary">
                <span className="font-caption">{delta < 0 ? "▼ −" : "▲ +"}{fmt(Math.abs(delta))}</span> past {active.id}
              </p>
            )}
          </div>
          <LineChart points={series} estimatedBefore={estimatedBefore} height={180} onScrub={setScrub} />
          {estimatedBefore && series[0] && series[0].day < estimatedBefore ? (
            <p className="flex items-center gap-ds-xs font-body text-[11px] text-muted-foreground">
              <span aria-hidden="true" className="inline-block w-6 border-t-[3px] border-dashed border-line" />
              estimated from your transactions · real balances since {new Date(`${estimatedBefore}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            </p>
          ) : null}
          <LensTiles options={offered.map((r) => ({ id: r.id, label: r.id }))} value={active.id} onChange={(v) => { setRange(v); setScrub(null) }} />
          <dl className="grid grid-cols-2 gap-ds-sm border-t border-line-soft pt-ds-md">
            {[
              ["Low", lows.length ? fmt(Math.min(...lows)) : "–"],
              ["High", lows.length ? fmt(Math.max(...lows)) : "–"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="font-body text-caption text-muted-foreground">{k}</dt>
                <dd className="font-caption text-[15px] tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {txs === null ? <FlowSkeleton /> : <MonthCard txs={list} overrides={overrides} onShow={onShow} />}

      {empty ? (
        <div className="space-y-ds-sm rounded-lg border border-dashed border-line p-5">
          <p className="font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Where it sits</p>
          <p className="font-body text-caption text-muted-foreground">Nothing linked yet. Link a bank to see your balances here.</p>
          <button type="button" onClick={onOpenProfile} className="ds-button ds-button-primary min-h-[56px] w-full border border-line">Link a bank</button>
        </div>
      ) : (
        <section className="rounded-lg border border-line bg-card">
          <div aria-hidden="true" className="deed-band bg-secondary" />
          <div className="flex items-baseline justify-between gap-ds-sm px-5 pt-5">
            <h3 className="font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Where it sits</h3>
            <span className="font-body text-caption text-muted-foreground">past {active.id}</span>
          </div>
          <div className="space-y-ds-sm px-5 pb-5 pt-ds-md">
            <div className="flex h-3 gap-0.5 overflow-hidden rounded-lg bg-muted" role="img" aria-label="Share of total by bucket">
              {(["cash", "investments"] as Bucket[]).map((b) => {
                const pos = byBucket.cash + byBucket.investments
                return byBucket[b] > 0 && pos > 0 ? <span key={b} className={`${BUCKET_DOT[b]}`} style={{ width: `${(byBucket[b] / pos) * 100}%` }} /> : null
              })}
            </div>
            <p className="font-body text-caption text-muted-foreground">
              {(["cash", "investments"] as Bucket[]).map((b) => `${b === "cash" ? "Cash" : "Investments"} ${byBucket.cash + byBucket.investments > 0 ? Math.round((byBucket[b] / (byBucket.cash + byBucket.investments)) * 100) : 0}%`).join(" · ")}
              {byBucket.credit < 0 ? <> · Credit owed <span className="font-caption">{fmt(Math.abs(byBucket.credit))}</span></> : ""}
            </p>
          </div>
          {BUCKETS.map((g) => {
            const banks = bankRows(g.id)
            const manuals = manualRows(g.id)
            if (banks.length + manuals.length === 0) return null
            const sum = byBucket[g.id]
            return (
              <div key={g.id} className="border-t border-line-soft pb-ds-xs pt-ds-sm">
                <div className="flex items-center justify-between gap-ds-sm px-5 py-ds-xs">
                  <h4 className="font-label text-[13px] text-muted-foreground">{g.label}</h4>
                  <span className="font-caption text-caption text-muted-foreground tabular-nums">{fmt(sum)}</span>
                </div>
                <ul className="divide-y divide-line-soft">
                  {banks.map((a, index) => (
                    <li key={a.account_id} data-index={index}>
                      <button type="button" onClick={() => setOpen(a)} className="flex min-h-[56px] w-full items-center justify-between gap-ds-sm px-5 py-ds-sm text-left active:bg-muted">
                        <div className="min-w-0">
                          <p className="flex items-center gap-ds-sm truncate font-body text-body"><span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${BUCKET_DOT[g.id]}`} />{a.name}</p>
                          <p className="truncate font-body text-caption text-muted-foreground">{[a.institution, a.subtype].filter(Boolean).join(" · ")}{a.mask ? ` ···${a.mask}` : ""}</p>
                        </div>
                        <span className="shrink-0 text-right font-caption text-body tabular-nums">
                          {fmt2(signedBalance(a.type, a.current, a.available))}
                          <br />
                          {(() => {
                            const c = change(a)
                            return c && Math.abs(c.value) >= 1 ? <Pill value={c.value} pct={g.id === "credit" ? null : c.pct} /> : null
                          })()}
                        </span>
                      </button>
                    </li>
                  ))}
                  {manuals.map((m, index) => (
                    <li key={m.id} data-index={index}>
                      <button type="button" onClick={() => setOpen(m)} className="flex min-h-[56px] w-full items-center justify-between gap-ds-sm px-5 py-ds-sm text-left active:bg-muted">
                        <div className="flex min-w-0 items-center gap-ds-sm">
                          <p className="truncate font-body text-body">{m.name}</p>
                          <span className="shrink-0 font-body text-caption text-muted-foreground">Manual</span>
                        </div>
                        <span className="shrink-0 text-right font-caption text-body tabular-nums">
                          {fmt2(signedBalance(manualType(m), m.balance, null))}
                          <br />
                          <span className="font-body text-[11px] text-muted-foreground">updated {new Date(m.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </section>
      )}

      <AnimatePresence>
        {open ? <AccountDetail key={"account_id" in open ? open.account_id : open.id} account={open} txs={list} overrides={overrides} snapshots={liveSnaps} onClose={() => setOpen(null)} /> : null}
      </AnimatePresence>
    </div>
  )
}
