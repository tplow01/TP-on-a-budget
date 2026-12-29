import { useEffect, useMemo, useRef, useSyncExternalStore } from "react"
import { createDefaultState, type BudgetState, type IncomeSettings } from "../lib/budget"
import { createBudgetSync, type Edit } from "../lib/budgetSync"
import type { WeeklyBudget } from "../lib/weekly"
import { localCache, type BudgetStore } from "../lib/storage"

export type { SyncStatus } from "../lib/budgetSync"

const SAVE_DELAY_MS = 600
const touch = (s: BudgetState): BudgetState => ({ ...s, updatedAt: new Date().toISOString() })

export function useBudget(store: BudgetStore | null) {
  const sync = useMemo(() => createBudgetSync(store, localCache), [store])
  const { state, status } = useSyncExternalStore(sync.subscribe, sync.getSnapshot)
  const syncRef = useRef(sync)
  syncRef.current = sync

  /* Load now, when this tab comes back (edits from other devices) and when back online. */
  useEffect(() => {
    if (!store) return
    const refresh = () => void (document.visibilityState === "visible" ? sync.sync() : sync.flush())
    const online = () => void sync.sync()
    online()
    document.addEventListener("visibilitychange", refresh)
    window.addEventListener("focus", refresh)
    window.addEventListener("online", online)
    return () => {
      document.removeEventListener("visibilitychange", refresh)
      window.removeEventListener("focus", refresh)
      window.removeEventListener("online", online)
    }
  }, [store, sync])

  /* The device cache is written on every edit; the cloud save is debounced. */
  useEffect(() => {
    if (!store) return
    const timer = window.setTimeout(() => void sync.flush(), SAVE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [store, sync, state])

  const actions = useMemo(() => {
    const edit = (fn: Edit) => syncRef.current.edit(fn)
    return {
      updateIncome: (patch: Partial<IncomeSettings>) => edit((s) => touch({ ...s, income: { ...s.income, ...patch } })),
      /** `fn` may run again over a newer cloud copy. Returning its argument changes nothing. */
      setWeekly: (fn: (w: WeeklyBudget | undefined) => WeeklyBudget | undefined) =>
        edit((s) => {
          const weekly = fn(s.weekly)
          return weekly === s.weekly ? s : touch({ ...s, weekly })
        }),
      /** Back to a blank budget everywhere (the reset syncs to other devices). */
      resetAll: () => edit(() => createDefaultState()),
      retrySync: () => void syncRef.current.sync(),
    }
  }, [])

  return { state, actions, status }
}

export type BudgetActions = ReturnType<typeof useBudget>["actions"]
