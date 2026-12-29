import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTransactions } from "./useTransactions"
import { BANK_UPDATED_EVENT, readCategoryOverrides, setCategoryOverride } from "../lib/transactions"
import { readMerchantRules, setMerchantRule, withRules } from "../lib/rules"
import { merchantKey } from "../lib/merchant"
import { changeSaved, dismissFailure, emptyRelabelState, planRelabel, relabelFailed, startRelabel, visibleLabels, type Change, type RelabelRequest, type RelabelState } from "../lib/relabel"
import { readSavedAccounts, type BankAccount } from "../lib/plaid"
import { readManualAccounts, readSnapshots, type ManualAccount, type Snapshot } from "../lib/networth"

const SNAPSHOT_DAYS = 90

interface Bag extends RelabelState {
  uid: string | null
  accounts: BankAccount[]
  manual: ManualAccount[]
  snapshots: Snapshot[]
  loaded: boolean
}
const EMPTY_BAG = { ...emptyRelabelState(), accounts: [] as BankAccount[], manual: [] as ManualAccount[], snapshots: [] as Snapshot[], loaded: false }

const persist = (c: Change) => (c.kind === "rule" ? setMerchantRule(c.key, c.label) : setCategoryOverride(c.id, c.label))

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
  const { accounts, manual, snapshots, pending, failed } = mine
  const { perTxn, rules } = useMemo(() => visibleLabels(mine), [mine.perTxn, mine.rules, pending])
  // Merchant rules folded into the per-transaction map, so every existing categoryOf(t, overrides) call just works.
  const overrides = useMemo(() => withRules(txs ?? [], perTxn, rules), [txs, perTxn, rules])
  const loaded = !userId || mine.loaded
  const reload = useCallback(() => window.dispatchEvent(new Event(BANK_UPDATED_EVENT)), [])

  const seqRef = useRef(0)
  const queueRef = useRef<Promise<unknown>>(Promise.resolve())

  /** Show the pick at once, then save it. Resolves false (and rolls back) when it did not save. */
  const relabel = useCallback(
    (req: RelabelRequest): Promise<boolean> => {
      const t = txs?.find((x) => x.transaction_id === req.id)
      const changes = planRelabel(t, req)
      const seq = ++seqRef.current
      const update = (f: (b: Bag) => Bag) => setBag((b) => (b.uid === userId ? f(b) : b))
      update((b) => startRelabel(b, seq, req, changes))
      // One save at a time, so two quick picks reach the server in the order they were made.
      const save = queueRef.current.then(async () => {
        let saved = 0
        try {
          for (const change of changes) {
            await persist(change)
            saved++
            update((b) => changeSaved(b, seq, change))
          }
        } catch (error) {
          console.error("Label save failed", error)
          update((b) => relabelFailed(b, { ...req, seq, merchant: t ? merchantKey(t) : "this charge", partial: saved > 0 }))
          // Part of it reached the server: re-read so the screen matches what was kept.
          if (saved > 0) window.dispatchEvent(new Event(BANK_UPDATED_EVENT))
          return false
        }
        window.dispatchEvent(new Event(BANK_UPDATED_EVENT))
        return true
      })
      queueRef.current = save
      return save
    },
    [txs, userId],
  )
  const dismissRelabelFailure = useCallback((seq: number) => setBag((b) => dismissFailure(b, seq)), [])

  useEffect(() => {
    let live = true
    let latestLoad = 0
    if (!userId) {
      setBag({ uid: null, ...EMPTY_BAG })
      return
    }
    setBag((b) => (b.uid === userId ? b : { uid: userId, ...EMPTY_BAG }))
    const load = () => {
      const mineLoad = ++latestLoad
      void Promise.all([
        readCategoryOverrides(),
        readMerchantRules(),
        readSavedAccounts(),
        readManualAccounts(),
        readSnapshots(isoDaysAgo(SNAPSHOT_DAYS)),
      ]).then(([perTxn, rules, accounts, manual, snapshots]) => {
        // Keep in-flight and failed picks, and ignore a read that a newer one has overtaken.
        if (live && mineLoad === latestLoad) setBag((b) => ({ ...b, uid: userId, perTxn, rules, accounts, manual, snapshots, loaded: true }))
      })
    }
    load()
    window.addEventListener(BANK_UPDATED_EVENT, load)
    return () => {
      live = false
      window.removeEventListener(BANK_UPDATED_EVENT, load)
    }
  }, [userId])

  return { txs, overrides, rules, accounts, manual, snapshots, loaded, reload, relabel, relabelFailures: failed, dismissRelabelFailure }
}

export type TrackerData = ReturnType<typeof useTrackerData>
