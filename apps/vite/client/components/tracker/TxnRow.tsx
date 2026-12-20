import { useState } from "react"
import { Landmark } from "lucide-react"
import { CATEGORIES, fmt2 } from "../../lib/budget"
import { LABELS, labelById, type LabelId } from "../../lib/labels"
import { merchantKey } from "../../lib/merchant"
import type { BankAccount } from "../../lib/plaid"
import { isRuleable } from "../../lib/rules"
import { purchaseDate, type Txn } from "../../lib/transactions"

interface Props {
  t: Txn
  account?: BankAccount
  label: LabelId | null
  /** True when we can't tell what this was for; the picker is then shown straight away. */
  unknown: boolean
  onRelabel: (id: string, label: LabelId, applyToMerchant: boolean) => void
}

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })

/** A transaction line that expands to show its account and a label picker (optionally applied to the whole merchant). */
export function TxnRow({ t, account, label, unknown, onRelabel }: Props) {
  const [open, setOpen] = useState(false)
  const [changing, setChanging] = useState(false)
  const [applyAll, setApplyAll] = useState(true)
  const merchant = merchantKey(t)
  const canRule = isRuleable(merchant)
  const bought = purchaseDate(t)
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-ds-sm px-ds-md py-ds-sm text-left"
      >
        <span className="block min-w-0">
          <span className="block truncate font-body text-[14px]">{t.merchant_name || t.name || "Unknown merchant"}</span>
          <span className="block font-caption text-caption text-muted-foreground">
            {shortDate(bought)}
            {label ? ` · ${labelById(label).name}` : ""}
            {t.pending ? " · Pending" : ""}
          </span>
        </span>
        <span className="block shrink-0 font-label text-[14px] font-bold">{fmt2(Number(t.amount))}</span>
      </button>
      {open ? (
        <div className="space-y-ds-xs border-t-2 border-dashed border-foreground/30 px-ds-md py-ds-sm">
          <div className="flex items-center gap-ds-xs font-caption text-caption text-muted-foreground">
            <Landmark className="size-3.5" strokeWidth={2.5} />
            {account ? (account.institution ? `${account.institution} · ${account.name}` : account.name) : "Account unavailable"}
            {account?.mask ? ` ···${account.mask}` : ""}
          </div>
          {bought !== t.date ? <p className="font-caption text-caption text-muted-foreground">Posted {shortDate(t.date)}</p> : null}
          {t.name && t.merchant_name && t.name !== t.merchant_name ? (
            <p className="font-caption text-caption text-muted-foreground">Bank description: {t.name}</p>
          ) : null}
          {t.pfc_detailed ? (
            <p className="font-caption text-caption text-muted-foreground">Bank category: {t.pfc_detailed.replaceAll("_", " ").toLowerCase()}</p>
          ) : null}
          {unknown || changing ? (
          <>
          <label className="ds-field">
            <span className="ds-field-label uppercase">What was it for?</span>
            <select
              value={label ?? ""}
              onChange={(e) => onRelabel(t.transaction_id, e.target.value as LabelId, canRule && applyAll)}
              className="min-h-[48px] w-full rounded-md border-2 border-foreground bg-card px-ds-sm font-caption text-[15px]"
            >
              {label === null ? <option value="" disabled>Not spending</option> : null}
              {CATEGORIES.map((c) => {
                const labels = LABELS.filter((l) => l.band === c.id)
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
          </label>
          {canRule ? (
            <label className="flex min-h-[44px] items-center gap-ds-xs font-caption text-[14px]">
              <input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} className="size-5 border-2 border-foreground" />
              Apply to all {merchant}
            </label>
          ) : null}
          </>
          ) : (
            <button type="button" onClick={() => setChanging(true)} className="min-h-[44px] font-caption text-[14px] underline">
              Wrong label? Change
            </button>
          )}
        </div>
      ) : null}
    </li>
  )
}
