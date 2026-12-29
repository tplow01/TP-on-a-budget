import { isPeerPayment, labelOf, purchaseDate, type CategoryOverrides, type Txn } from "./transactions"

const DAY = 86400000
const dayNum = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY

/** We genuinely don't know what this was for: unsorted, or a peer payment nobody has explained yet. */
export function isUnknown(t: Txn, overrides: CategoryOverrides): boolean {
  if (overrides[t.transaction_id]) return false
  const label = labelOf(t, overrides)
  return label === "unsorted" || (label !== null && isPeerPayment(t))
}

/**
 * Recent spending the app genuinely can't place: unsorted, or an unexplained peer payment. Anything already answered (per transaction or by a merchant rule, both of
 * which live in `overrides`) is left out. Biggest first, capped at `limit`. Never blocks anything.
 */
export function needsALook(txs: Txn[], overrides: CategoryOverrides, now: Date = new Date(), limit = 5): Txn[] {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY
  return txs
    .filter((t) => {
      if (!(Number(t.amount) > 0) || overrides[t.transaction_id]) return false
      if (today - dayNum(purchaseDate(t)) > 30) return false
      return isUnknown(t, overrides)
    })
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, limit)
}
