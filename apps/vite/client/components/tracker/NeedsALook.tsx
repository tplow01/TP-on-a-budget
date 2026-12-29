import { useRef, useState } from "react"
import { fmt2 } from "../../lib/budget"
import { labelById, type LabelId } from "../../lib/labels"
import { SPEND_GROUPS } from "../../lib/spendGroups"
import { merchantKey } from "../../lib/merchant"
import { needsALook } from "../../lib/needsLook"
import { canRuleTxn } from "../../lib/relabel"
import { LabelIcon } from "../budget/icons"
import { isPeerPayment, purchaseDate, type CategoryOverrides, type Txn } from "../../lib/transactions"

interface Props {
  txs: Txn[]
  overrides: CategoryOverrides
  /** Resolves true only once the pick is saved. */
  onRelabel: (id: string, label: LabelId, applyToMerchant: boolean) => Promise<boolean>
}

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })

const PEER_CHIPS: LabelId[] = ["eating_out", "going_out", "sent_to_people"]
const UNSORTED_CHIPS: LabelId[] = ["groceries", "eating_out", "shopping"]

/** Optional queue of spending we can't place. Answering one teaches the app about that merchant; ignoring it costs nothing. */
export function NeedsALook({ txs, overrides, onRelabel }: Props) {
  const [hidden, setHidden] = useState(false)
  const [more, setMore] = useState<string | null>(null)
  const [applyAll, setApplyAll] = useState<Record<string, boolean>>({})
  const [note, setNote] = useState<string | null>(null)
  const lastPick = useRef(0)
  const items = needsALook(txs, overrides)
  if (hidden || (items.length === 0 && !note)) return null

  const choose = (t: Txn, label: LabelId) => {
    const key = merchantKey(t)
    const rule = canRuleTxn(t) && (applyAll[t.transaction_id] ?? true)
    const pick = ++lastPick.current
    const done = rule ? `✓ ${key} → ${labelById(label).name}. Past and future ${key} charges follow.` : `✓ ${labelById(label).name}.`
    setMore(null)
    setNote("Saving…")
    // A failure clears the note; the app-wide alert explains it.
    void onRelabel(t.transaction_id, label, rule).then((ok) => {
      if (pick === lastPick.current) setNote(ok ? done : null)
    })
  }

  return (
    <section className=" border border-line bg-card">
      <div aria-hidden="true" className="deed-band bg-accent" />
      <div className="flex items-center justify-between gap-ds-sm px-5 pt-ds-sm">
        <h2 className="flex items-center gap-ds-sm card-title">
          Needs a look
          {items.length > 0 ? (
            <span className="flex size-6 items-center justify-center rounded-full bg-muted font-body text-caption tracking-normal tabular-nums text-foreground">
              {items.length}
              <span className="sr-only"> to sort</span>
            </span>
          ) : null}
        </h2>
        <button type="button" onClick={() => setHidden(true)} className="min-h-[44px] min-w-[56px] border border-line px-ds-sm font-label text-caption">
          Hide
        </button>
      </div>
      {note ? <p className="px-5 py-ds-sm font-body text-label text-muted-foreground">{note}</p> : null}
      <ul className="divide-y divide-line-soft pb-ds-sm">
        {items.map((t) => {
          const peer = isPeerPayment(t)
          const key = merchantKey(t)
          const canRule = canRuleTxn(t)
          return (
            <li key={t.transaction_id} className="space-y-ds-sm px-5 py-ds-md">
              <div className="flex items-start justify-between gap-ds-sm">
                <span className="block min-w-0">
                  <span className="block truncate font-body text-row">{t.merchant_name || t.name || "Unknown merchant"}</span>
                  <span className="block font-body text-caption text-muted-foreground">
                    {shortDate(purchaseDate(t))} · {peer ? "Sent to a person" : "Unsorted"}
                  </span>
                </span>
                <span className="shrink-0 font-caption text-row font-bold tabular-nums">{fmt2(Number(t.amount))}</span>
              </div>
              <div className="flex flex-wrap gap-ds-xs">
                {(peer ? PEER_CHIPS : UNSORTED_CHIPS).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => choose(t, l)}
                    className="flex min-h-[44px] items-center gap-1.5 border border-line px-ds-sm font-label text-caption"
                  >
                    <LabelIcon label={l} />
                    {labelById(l).name}
                  </button>
                ))}
                <button
                  type="button"
                  aria-expanded={more === t.transaction_id}
                  onClick={() => setMore(more === t.transaction_id ? null : t.transaction_id)}
                  className="min-h-[44px] border border-line px-ds-sm font-label text-caption"
                >
                  More…
                </button>
              </div>
              {more === t.transaction_id ? (
                <select
                  defaultValue=""
                  onChange={(e) => e.target.value && choose(t, e.target.value as LabelId)}
                  className="min-h-[48px] w-full border border-line bg-card px-ds-sm font-body text-row"
                >
                  <option value="" disabled>
                    What was it for?
                  </option>
                  {SPEND_GROUPS.map((g) => (
                    <optgroup key={g.id} label={g.name}>
                      {g.labels.filter((l) => l !== "unsorted").map((l) => (
                        <option key={l} value={l}>
                          {labelById(l).name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              ) : null}
              {canRule ? (
                <label className="flex min-h-[44px] items-center gap-ds-xs font-body text-row">
                  <input
                    type="checkbox"
                    checked={applyAll[t.transaction_id] ?? true}
                    onChange={(e) => setApplyAll({ ...applyAll, [t.transaction_id]: e.target.checked })}
                    className="size-5 border border-line"
                  />
                  Apply to all {key}
                </label>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
