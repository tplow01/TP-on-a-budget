import type { BankAccount } from "../../lib/plaid"
import type { ManualAccount, Snapshot } from "../../lib/networth"
import { signedBalance } from "../../lib/networth"
import { labelOf, type CategoryOverrides, type Txn } from "../../lib/transactions"
import { LabelIcon } from "../budget/icons"
import { fmt2 } from "../../lib/budget"
import { Sheet } from "../shared/Sheet"
import { LineChart } from "./LineChart"

interface Props {
  account: BankAccount | ManualAccount
  txs: Txn[]
  overrides: CategoryOverrides
  snapshots: Snapshot[]
  onClose: () => void
}

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })

export function AccountDetail({ account, txs, overrides, snapshots, onClose }: Props) {
  const isBank = "account_id" in account
  const id = isBank ? account.account_id : account.id
  const type = isBank ? account.type : account.type === "investment" ? "investment" : account.type === "credit" ? "credit" : "other"
  const balance = isBank ? signedBalance(account.type, account.current, account.available) : signedBalance(type, account.balance, null)
  const series = snapshots
    .filter((s) => s.account_id === id)
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((s) => ({ day: s.day, total: signedBalance(s.type, s.current, s.available) }))
  const rows = isBank ? txs.filter((t) => t.account_id === id).sort((a, b) => b.date.localeCompare(a.date)) : []

  return (
    <Sheet title={account.name} plate="bg-secondary text-white" back="Close" onBack={onClose} bare>
      <p className="text-center font-display text-figure font-black leading-none tabular-nums">{fmt2(balance)}</p>
      <LineChart points={series} />
      <section className="border border-line bg-card">
        <div aria-hidden="true" className="deed-band bg-accent" />
        <h3 className="px-5 pb-ds-xs pt-5 card-title">Transactions</h3>
        {isBank && rows.length > 0 ? (
          <ul className="divide-y divide-line-soft">
            {rows.map((t) => {
              const label = labelOf(t, overrides)
              return (
                <li key={t.transaction_id} className="flex items-center justify-between gap-ds-sm px-5 py-ds-sm">
                  {label ? <LabelIcon label={label} className="size-6 shrink-0 text-muted-foreground" /> : <span aria-hidden="true" className="size-6 shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-body text-body">{t.merchant_name ?? t.name ?? "Transaction"}</p>
                    <p className="font-body text-caption text-muted-foreground">{shortDate(t.date)}</p>
                  </div>
                  <span className="shrink-0 font-caption text-body tabular-nums data-[inflow=true]:text-success" data-inflow={t.amount < 0}>{t.amount < 0 ? "+" : "−"}{fmt2(Math.abs(t.amount))}</span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="px-5 pb-5 pt-ds-sm font-body text-caption text-muted-foreground">{isBank ? "No transactions yet" : "No transactions for manual accounts"}</p>
        )}
      </section>
    </Sheet>
  )
}
