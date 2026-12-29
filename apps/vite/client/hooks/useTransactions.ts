import { useEffect, useState } from "react"
import { BANK_UPDATED_EVENT, readTransactions, type Txn } from "../lib/transactions"

/** Transactions from the last `days` days; reloads whenever bank data changes or the user signs in.
 * `txs` is null until the first read works; a failed re-read keeps the last good rows. */
export function useTransactions(days = 45, userId: string | null = null): { txs: Txn[] | null; failed: boolean } {
  // Tag the data with its owner so one user's rows are never returned for another user.
  const [state, setState] = useState<{ uid: string | null; txs: Txn[] | null; failed: boolean }>({ uid: userId, txs: null, failed: false })
  useEffect(() => {
    if (!userId) {
      setState({ uid: null, txs: [], failed: false })
      return
    }
    setState((s) => (s.uid === userId ? s : { uid: userId, txs: null, failed: false }))
    let live = true
    let latest = 0
    const load = () => {
      const since = new Date(Date.now() - days * 86400000)
      const iso = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, "0")}-${String(since.getDate()).padStart(2, "0")}`
      const mine = ++latest
      const current = () => live && mine === latest
      readTransactions(iso).then(
        (txs) => current() && setState({ uid: userId, txs, failed: false }),
        () => current() && setState((s) => ({ ...s, failed: true })),
      )
    }
    load()
    window.addEventListener(BANK_UPDATED_EVENT, load)
    return () => {
      live = false
      window.removeEventListener(BANK_UPDATED_EVENT, load)
    }
  }, [days, userId])
  return state.uid === userId ? { txs: state.txs, failed: state.failed } : { txs: null, failed: false }
}
