import { createDefaultState, type BudgetState } from "./budget"
import { SaveConflict, type BudgetCache, type BudgetStore, type CloudBudget } from "./storage"

/** local = no cloud store · loading = first fetch · saving/synced = cloud ok · offline/error = cloud failed */
export type SyncStatus = "local" | "loading" | "saving" | "synced" | "offline" | "error"

/** A change to the budget. Must be safe to replay on a newer copy; return the same object for "no change". */
export type Edit = (s: BudgetState) => BudgetState

const MAX_CONFLICTS = 3

const untouched = (s: BudgetState) => JSON.stringify({ ...s, updatedAt: "" }) === JSON.stringify({ ...createDefaultState(), updatedAt: "" })

/** Same content, whatever the key order or timestamp spelling the database hands back. */
const fingerprint = (s: BudgetState) =>
  JSON.stringify({ ...s, updatedAt: Date.parse(s.updatedAt) }, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v,
  )

/**
 * Keeps one budget in step with the cloud. Every save is compare-and-swap on `rev`;
 * edits not yet saved are kept as functions and replayed over whatever the cloud holds.
 */
export function createBudgetSync(store: BudgetStore | null, cache: BudgetCache) {
  const cached = cache.read()
  let state = cached?.state ?? createDefaultState()
  let rev = cached?.rev ?? null
  let dirty = cached?.dirty ?? false
  let ready = false
  const queue: Edit[] = []
  /** The save we have not heard back from. */
  let sent: { print: string; n: number } | null = null
  let snapshot: { state: BudgetState; status: SyncStatus } = { state, status: store ? "loading" : "local" }
  const listeners = new Set<() => void>()
  let chain: Promise<void> = Promise.resolve()

  const emit = (status = snapshot.status) => {
    if (snapshot.state === state && snapshot.status === status) return
    snapshot = { state, status }
    listeners.forEach((l) => l())
  }
  const persist = () => cache.write(state, { rev, dirty })

  /** Take the cloud copy and put the unsaved edits back on top. */
  const adopt = (remote: CloudBudget | null) => {
    // Our own save landed but the reply was lost: don't apply those edits twice.
    if (sent && remote && fingerprint(remote.state) === sent.print) queue.splice(0, sent.n)
    sent = null
    if (!remote) {
      rev = null
      return
    }
    state = queue.reduce((s, edit) => edit(s), remote.state)
    rev = remote.rev
    dirty = queue.length > 0
    persist()
    emit()
  }

  const pull = async (cloud: BudgetStore) => {
    const remote = await cloud.load()
    if (!ready) {
      if (!remote) {
        dirty = dirty || (rev === null && !untouched(state))
        rev = null
      } else if (!(dirty && remote.rev === rev)) adopt(remote)
      ready = true
    } else if (remote && remote.rev !== rev) adopt(remote)
  }

  const push = async (cloud: BudgetStore) => {
    let conflicts = 0
    while (dirty) {
      emit("saving")
      const n = queue.length
      const sending = state
      sent = { print: fingerprint(sending), n }
      try {
        rev = await cloud.save(sending, rev)
      } catch (e) {
        if (!(e instanceof SaveConflict) || ++conflicts > MAX_CONFLICTS) throw e
        adopt(await cloud.load())
        continue
      }
      sent = null
      queue.splice(0, n)
      dirty = queue.length > 0
      persist()
    }
  }

  /** One cloud job at a time. */
  const run = (job: (cloud: BudgetStore) => Promise<void>) => {
    if (!store) return chain
    chain = chain.then(async () => {
      try {
        await job(store)
        emit("synced")
      } catch {
        emit(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error")
      }
    })
    return chain
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    edit(fn: Edit) {
      const next = fn(state)
      if (next === state) return
      state = next
      if (store) queue.push(fn)
      dirty = true
      persist()
      emit()
    },
    /** Read the cloud, then save anything unsaved. */
    sync() {
      if (!ready && store) emit("loading")
      return run(async (cloud) => {
        await pull(cloud)
        await push(cloud)
      })
    },
    /** Save unsaved edits (reading first if the cloud has never been seen). */
    flush() {
      if (!dirty) return chain
      return run(async (cloud) => {
        if (!ready) await pull(cloud)
        await push(cloud)
      })
    },
  }
}
