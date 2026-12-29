import { motion } from "framer-motion"
import { useEffect, useRef } from "react"
import { X } from "lucide-react"
import type { BankAccount } from "../../lib/plaid"
import type { ManualAccount, Snapshot } from "../../lib/networth"
import { signedBalance } from "../../lib/networth"
import { labelOf, type CategoryOverrides, type Txn } from "../../lib/transactions"
import { LabelIcon } from "../budget/icons"
import { fmt2 } from "../../lib/budget"
import { LineChart } from "./LineChart"

interface Props {
  account: BankAccount | ManualAccount
  txs: Txn[]
  overrides: CategoryOverrides
  snapshots: Snapshot[]
  onClose: () => void
}

const SHEET = {
  initial: { y: "100%" },
  animate: { y: 0 },
  exit: { y: "100%" },
  transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const },
}

export function AccountDetail({ account, txs, overrides, snapshots, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onClose])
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
    <div className="fixed inset-0 z-50">
      <motion.div className="absolute inset-0 bg-foreground/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
      <motion.div {...SHEET} className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-[480px]">
        <div role="dialog" aria-modal="true" aria-label={account.name} className="max-h-[min(85vh,calc(100dvh-env(safe-area-inset-top)-16px))] overflow-y-auto rounded-t-lg border-x border-t border-line bg-background pb-[max(env(safe-area-inset-bottom),34px)]">
          <div className="flex items-center justify-between gap-ds-sm border-b border-line-soft px-ds-md py-ds-md">
            <h2 className="min-w-0 truncate font-heading text-heading font-extrabold">{account.name}</h2>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-line bg-card">
              <X className="size-5" strokeWidth={3} />
            </button>
          </div>
          <div className="space-y-ds-md p-ds-md">
            <p className="font-display text-[40px] font-black leading-none tabular-nums">{fmt2(balance)}</p>
            <LineChart points={series} />
            <section className="rounded-lg border border-line bg-card">
              <div aria-hidden="true" className="deed-band bg-secondary" />
              <h3 className="px-5 pb-ds-xs pt-5 font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Transactions</h3>
              {isBank && rows.length > 0 ? (
                <ul className="divide-y divide-line-soft">
                  {rows.map((t, index) => {
                    const label = labelOf(t, overrides)
                    return (
                    <li key={t.transaction_id} data-index={index} className="flex items-center justify-between gap-ds-sm px-5 py-ds-sm">
                      {label ? <LabelIcon label={label} className="size-6 shrink-0 text-muted-foreground" /> : <span aria-hidden="true" className="size-6 shrink-0" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-body text-body">{t.merchant_name ?? t.name ?? "Transaction"}</p>
                        <p className="font-body text-caption text-muted-foreground">{t.date}</p>
                      </div>
                      <span className="shrink-0 font-caption text-body tabular-nums data-[inflow=true]:text-success" data-inflow={t.amount < 0}>{t.amount < 0 ? "+" : "-"}{fmt2(Math.abs(t.amount))}</span>
                    </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="px-5 pb-5 pt-ds-sm font-body text-caption text-muted-foreground">{isBank ? "No transactions yet" : "No transactions for manual accounts"}</p>
              )}
            </section>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
