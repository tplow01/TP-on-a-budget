import { useState } from "react"
import { Landmark } from "lucide-react"
import { labelById, type LabelId } from "../../lib/labels"
import { signed, SPEND_GROUPS } from "../../lib/spendGroups"
import { merchantKey } from "../../lib/merchant"
import type { BankAccount } from "../../lib/plaid"
import { canRuleTxn } from "../../lib/relabel"
import { LabelIcon } from "../budget/icons"
import { purchaseDate, type Txn } from "../../lib/transactions"

interface Props {
  t: Txn
  account?: BankAccount
  label: LabelId | null
  onRelabel: (id: string, label: LabelId, applyToMerchant: boolean) => void
}

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })

/** A transaction line that expands to show its account and a label picker (optionally applied to the whole merchant). */
export function TxnRow({ t, account, label, onRelabel }: Props) {
  const [open, setOpen] = useState(false)
  const [applyAll, setApplyAll] = useState(true)
  const merchant = merchantKey(t)
  const canRule = canRuleTxn(t)
  const bought = purchaseDate(t)
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-ds-sm px-ds-xs py-ds-sm text-left"
      >
        {label ? <LabelIcon label={label} className="size-6 shrink-0 text-muted-foreground" /> : <span aria-hidden="true" className="size-6 shrink-0" />}
        <span className="block min-w-0 flex-1">
          <span className="block truncate font-body text-row">{t.merchant_name || t.name || "Unknown merchant"}</span>
          <span className="block font-body text-caption text-muted-foreground">
            {shortDate(bought)}
            {label ? ` · ${labelById(label).name}` : ""}
            {label && Number(t.amount) < 0 ? " · Refund" : ""}
            {t.pending ? " · Pending" : ""}
          </span>
        </span>
        <span className="block shrink-0 font-caption text-row font-bold tabular-nums">{signed(Number(t.amount))}</span>
      </button>
      {open ? (
        <div className="space-y-ds-xs border-t border-line-soft px-ds-xs py-ds-sm">
          <div className="flex items-center gap-ds-xs font-body text-caption text-muted-foreground">
            <Landmark className="size-3.5" strokeWidth={2.5} />
            {account ? (account.institution ? `${account.institution} · ${account.name}` : account.name) : "Account unavailable"}
            {account?.mask ? ` ···${account.mask}` : ""}
          </div>
          {bought !== t.date ? <p className="font-body text-caption text-muted-foreground">Posted {shortDate(t.date)}</p> : null}
          {t.name && t.merchant_name && t.name !== t.merchant_name ? (
            <p className="font-body text-caption text-muted-foreground">Bank description: {t.name}</p>
          ) : null}
          {t.pfc_detailed ? (
            <p className="font-body text-caption text-muted-foreground">Bank category: {t.pfc_detailed.replaceAll("_", " ").toLowerCase()}</p>
          ) : null}
          <label className="ds-field">
            <span className="ds-field-label">Category</span>
            <select
              value={label ?? ""}
              onChange={(e) => onRelabel(t.transaction_id, e.target.value as LabelId, canRule && applyAll)}
              className="min-h-[48px] w-full border border-line bg-card px-ds-sm font-body text-row"
            >
              {label === null ? <option value="" disabled>Not spending</option> : null}
              {SPEND_GROUPS.map((g) => (
                <optgroup key={g.id} label={g.name}>
                  {g.labels.map((l) => (
                    <option key={l} value={l}>
                      {labelById(l).name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {canRule ? (
            <label className="flex min-h-[44px] items-center gap-ds-xs font-body text-row">
              <input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} className="size-5 border border-line" />
              Apply to all {merchant}
            </label>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
