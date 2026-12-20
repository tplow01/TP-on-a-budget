import { useCallback, useEffect, useMemo, useState } from "react"
import { useTransactions } from "./useTransactions"
import { BANK_UPDATED_EVENT, readCategoryOverrides, type CategoryOverrides } from "../lib/transactions"
import { readMerchantRules, withRules, type MerchantRules } from "../lib/rules"
import { readSavedAccounts, type BankAccount } from "../lib/plaid"
import { readManualAccounts, readSnapshots, type ManualAccount, type Snapshot } from "../lib/networth"

const SNAPSHOT_DAYS = 90

interface Bag {
  uid: string | null
  perTxn: CategoryOverrides
  rules: MerchantRules
  accounts: BankAccount[]
  manual: ManualAccount[]
  snapshots: Snapshot[]
  loaded: boolean
}
const EMPTY_BAG = { perTxn: {} as CategoryOverrides, rules: {} as MerchantRules, accounts: [] as BankAccount[], manual: [] as ManualAccount[], snapshots: [] as Snapshot[], loaded: false }

function isoDaysAgo(days: number) {
  const d = new Date(Date.now() - days * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/** One shared read of everything the three tabs need; re-reads whenever bank data changes. */
export function useTrackerData(userId: string | null) {
  const txs = useTransactions(180, userId)
  // Owner-tagged so a previous user's lists are never shown under a new user.
  const [bag, setBag] = useState<Bag>({ uid: userId, ...EMPTY_BAG })
  const mine = bag.uid === userId ? bag : { uid: userId, ...EMPTY_BAG }
  const { perTxn, rules, accounts, manual, snapshots } = mine
  // Merchant rules folded into the per-transaction map, so every existing categoryOf(t, overrides) call just works.
  const overrides = useMemo(() => withRules(txs ?? [], perTxn, rules), [txs, perTxn, rules])
  const loaded = !userId || mine.loaded
  const reload = useCallback(() => window.dispatchEvent(new Event(BANK_UPDATED_EVENT)), [])

  useEffect(() => {
    let live = true
    if (!userId) {
      setBag({ uid: null, ...EMPTY_BAG })
      return
    }
    setBag((b) => (b.uid === userId ? b : { uid: userId, ...EMPTY_BAG }))
    const load = () => {
      void Promise.all([
        readCategoryOverrides(),
        readMerchantRules(),
        readSavedAccounts(),
        readManualAccounts(),
        readSnapshots(isoDaysAgo(SNAPSHOT_DAYS)),
      ]).then(([perTxn, rules, accounts, manual, snapshots]) => {
        if (live) setBag({ uid: userId, perTxn, rules, accounts, manual, snapshots, loaded: true })
      })
    }
    load()
    window.addEventListener(BANK_UPDATED_EVENT, load)
    return () => {
      live = false
      window.removeEventListener(BANK_UPDATED_EVENT, load)
    }
  }, [userId])

  return { txs, overrides, rules, accounts, manual, snapshots, loaded, reload }
}

export type TrackerData = ReturnType<typeof useTrackerData>
