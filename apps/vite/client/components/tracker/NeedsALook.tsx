import { useState } from "react"
import { CATEGORIES, fmt2 } from "../../lib/budget"
import { LABELS, labelById, type LabelId } from "../../lib/labels"
import { merchantKey } from "../../lib/merchant"
import { needsALook } from "../../lib/needsLook"
import { isRuleable } from "../../lib/rules"
import { peerApp, purchaseDate, type CategoryOverrides, type Txn } from "../../lib/transactions"

interface Props {
  txs: Txn[]
  overrides: CategoryOverrides
  onRelabel: (id: string, label: LabelId, applyToMerchant: boolean) => void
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
  const items = needsALook(txs, overrides)
  if (hidden || (items.length === 0 && !note)) return null

  const choose = (t: Txn, label: LabelId) => {
    const key = merchantKey(t)
    const rule = isRuleable(key) && (applyAll[t.transaction_id] ?? true)
    onRelabel(t.transaction_id, label, rule)
    setMore(null)
    setNote(rule ? `✓ ${key} → ${labelById(label).name}. Past and future ${key} charges follow.` : `✓ ${labelById(label).name}.`)
  }

  return (
    <section className="border-4 border-foreground bg-card shadow-[4px_4px_0_0_var(--foreground)]">
      <div className="flex items-center justify-between gap-ds-sm border-b-4 border-foreground bg-accent px-ds-md py-ds-sm text-accent-foreground">
        <h3 className="font-label text-[13px] font-extrabold uppercase tracking-[0.06em]">Needs a look</h3>
        <button type="button" onClick={() => setHidden(true)} className="min-h-[44px] font-label text-[11px] font-extrabold uppercase underline">
          Hide
        </button>
      </div>
      {note ? <p className="px-ds-md py-ds-sm font-body text-[13px] text-muted-foreground">{note}</p> : null}
      <ul className="divide-y-2 divide-dashed divide-foreground/30">
        {items.map((t) => {
          const peer = peerApp(t) !== null
          const key = merchantKey(t)
          const canRule = isRuleable(key)
          return (
            <li key={t.transaction_id} className="space-y-ds-xs px-ds-md py-ds-sm">
              <div className="flex items-start justify-between gap-ds-sm">
                <span className="block min-w-0">
                  <span className="block truncate font-body text-[14px]">{t.merchant_name || t.name || "Unknown merchant"}</span>
                  <span className="block font-caption text-caption text-muted-foreground">
                    {shortDate(purchaseDate(t))} · {peer ? "Sent to a person" : "Unsorted"}
                  </span>
                </span>
                <span className="shrink-0 font-label text-[14px] font-bold">{fmt2(Number(t.amount))}</span>
              </div>
              <div className="flex flex-wrap gap-ds-xs">
                {(peer ? PEER_CHIPS : UNSORTED_CHIPS).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => choose(t, l)}
                    className="min-h-[44px] border-2 border-foreground bg-background px-ds-sm font-label text-[11px] font-extrabold uppercase tracking-[0.04em] shadow-[2px_2px_0_0_var(--foreground)]"
                  >
                    {labelById(l).name}
                  </button>
                ))}
                <button
                  type="button"
                  aria-expanded={more === t.transaction_id}
                  onClick={() => setMore(more === t.transaction_id ? null : t.transaction_id)}
                  className="min-h-[44px] border-2 border-foreground bg-card px-ds-sm font-label text-[11px] font-extrabold uppercase tracking-[0.04em] shadow-[2px_2px_0_0_var(--foreground)]"
                >
                  More…
                </button>
              </div>
              {more === t.transaction_id ? (
                <select
                  defaultValue=""
                  onChange={(e) => e.target.value && choose(t, e.target.value as LabelId)}
                  className="min-h-[48px] w-full rounded-md border-2 border-foreground bg-card px-ds-sm font-caption text-[15px]"
                >
                  <option value="" disabled>
                    What was it for?
                  </option>
                  {CATEGORIES.map((c) => {
                    const labels = LABELS.filter((l) => l.band === c.id && l.id !== "unsorted")
                    return labels.length ? (
                      <optgroup key={c.id} label={c.name}>
                        {labels.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </optgroup>
                    ) : null
                  })}
                </select>
              ) : null}
              {canRule ? (
                <label className="flex min-h-[44px] items-center gap-ds-xs font-caption text-[14px]">
                  <input
                    type="checkbox"
                    checked={applyAll[t.transaction_id] ?? true}
                    onChange={(e) => setApplyAll({ ...applyAll, [t.transaction_id]: e.target.checked })}
                    className="size-5 border-2 border-foreground"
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
