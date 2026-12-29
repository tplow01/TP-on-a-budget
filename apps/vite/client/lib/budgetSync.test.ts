import { describe, expect, it } from "vitest"
import { createDefaultState, normalizeState, type BudgetState } from "./budget"
import { createBudgetSync, type Edit } from "./budgetSync"
import { SaveConflict, type BudgetCache, type BudgetStore, type CachedBudget } from "./storage"

/** A cloud with one row. `rev` changes on every write. */
interface FakeCloud {
  row: null | { state: BudgetState; rev: string }
  down: boolean
  loseReply: boolean
  saves: number
  hold: null | Promise<void>
  put(state: BudgetState): void
  store: BudgetStore
}

function fakeCloud() {
  let n = 0
  const cloud: FakeCloud = {
    row: null,
    down: false,
    loseReply: false,
    saves: 0,
    hold: null,
    put(state) {
      cloud.row = { state, rev: `rev${++n}` }
    },
    store: {
      async load() {
        if (cloud.down) throw new Error("network")
        return cloud.row
      },
      async save(state, rev) {
        await cloud.hold
        if (cloud.down) throw new Error("network")
        if ((cloud.row?.rev ?? null) !== rev) throw new SaveConflict()
        cloud.saves++
        cloud.put(state)
        if (cloud.loseReply) {
          cloud.loseReply = false
          throw new Error("network")
        }
        return cloud.row!.rev
      },
      async clear() {
        cloud.row = null
      },
    },
  }
  return cloud
}

function fakeCache(initial: CachedBudget | null = null) {
  const cache = { value: initial, read: () => cache.value, write: (state: BudgetState, meta: { rev: string | null; dirty: boolean }) => void (cache.value = { state, ...meta }) }
  return cache satisfies BudgetCache
}

const salary =
  (grossAnnual: number): Edit =>
  (s) => ({ ...s, income: { ...s.income, grossAnnual }, updatedAt: new Date().toISOString() })
const rate =
  (stateTaxPct: number): Edit =>
  (s) => ({ ...s, income: { ...s.income, stateTaxPct }, updatedAt: new Date().toISOString() })
const saved = (gross: number) => {
  const s = createDefaultState()
  return { ...s, income: { ...s.income, grossAnnual: gross }, updatedAt: "2026-01-01T00:00:00.000Z" }
}

describe("budget sync", () => {
  it("never caches the untouched default, so signing in keeps the cloud copy", async () => {
    const cloud = fakeCloud()
    cloud.put(saved(100_000))
    const cache = fakeCache()
    const signedOut = createBudgetSync(null, cache)
    await signedOut.sync()
    await signedOut.flush()
    expect(cache.value).toBeNull()
    const signedIn = createBudgetSync(cloud.store, cache)
    await signedIn.sync()
    expect(signedIn.getSnapshot().state.income.grossAnnual).toBe(100_000)
    expect(cloud.saves).toBe(0)
  })

  it("lets the cloud win over a legacy cache with a newer stamp", async () => {
    const cloud = fakeCloud()
    cloud.put(saved(100_000))
    const blank = createDefaultState()
    const sync = createBudgetSync(cloud.store, fakeCache({ state: blank, rev: null, dirty: false }))
    await sync.sync()
    expect(sync.getSnapshot().state.income.grossAnnual).toBe(100_000)
    expect(cloud.saves).toBe(0)
  })

  it("recovers from a failed first load without overwriting", async () => {
    const cloud = fakeCloud()
    cloud.put(saved(100_000))
    cloud.down = true
    const sync = createBudgetSync(cloud.store, fakeCache())
    await sync.sync()
    expect(sync.getSnapshot().status).not.toBe("synced")
    sync.edit(rate(5))
    cloud.down = false
    await sync.flush()
    expect(cloud.row!.state.income).toMatchObject({ grossAnnual: 100_000, stateTaxPct: 5 })
    expect(sync.getSnapshot().status).toBe("synced")
  })

  it("keeps both edits when a stale tab saves after the phone", async () => {
    const cloud = fakeCloud()
    cloud.put(saved(1))
    const tab = createBudgetSync(cloud.store, fakeCache())
    const phone = createBudgetSync(cloud.store, fakeCache())
    await tab.sync()
    await phone.sync()
    phone.edit(salary(90_000))
    await phone.flush()
    tab.edit(rate(7))
    await tab.flush()
    expect(cloud.row!.state.income).toMatchObject({ grossAnnual: 90_000, stateTaxPct: 7 })
    expect(tab.getSnapshot().state.income).toMatchObject({ grossAnnual: 90_000, stateTaxPct: 7 })
  })

  it("saves an offline edit on reconnect, even against a newer cloud copy", async () => {
    const cloud = fakeCloud()
    cloud.put(saved(1))
    const cache = fakeCache()
    const sync = createBudgetSync(cloud.store, cache)
    await sync.sync()
    cloud.down = true
    sync.edit(rate(3))
    await sync.flush()
    expect(cache.value!.dirty).toBe(true)
    cloud.down = false
    cloud.put(saved(50_000))
    await sync.sync()
    expect(cloud.row!.state.income).toMatchObject({ grossAnnual: 50_000, stateTaxPct: 3 })
    expect(cache.value).toMatchObject({ dirty: false, rev: cloud.row!.rev })
  })

  it("after a reload, pushes dirty edits only when the cloud has not moved", async () => {
    const cloud = fakeCloud()
    cloud.put(saved(1))
    const clean = createBudgetSync(cloud.store, fakeCache({ state: saved(2), rev: cloud.row!.rev, dirty: true }))
    await clean.sync()
    expect(cloud.row!.state.income.grossAnnual).toBe(2)
    const moved = createBudgetSync(cloud.store, fakeCache({ state: saved(3), rev: "rev0", dirty: true }))
    await moved.sync()
    expect(moved.getSnapshot().state.income.grossAnnual).toBe(2)
    expect(cloud.row!.state.income.grossAnnual).toBe(2)
  })

  it("does not drop an edit made while a save is in flight", async () => {
    const cloud = fakeCloud()
    cloud.put(saved(1))
    const sync = createBudgetSync(cloud.store, fakeCache())
    await sync.sync()
    let release = () => {}
    cloud.hold = new Promise<void>((r) => (release = r))
    sync.edit(salary(10))
    const flushing = sync.flush()
    sync.edit(rate(4))
    release()
    await flushing
    expect(cloud.row!.state.income).toMatchObject({ grossAnnual: 10, stateTaxPct: 4 })
  })

  it("does not replay an edit whose save landed but whose reply was lost", async () => {
    const cloud = fakeCloud()
    cloud.put(saved(1))
    const sync = createBudgetSync(cloud.store, fakeCache())
    await sync.sync()
    cloud.loseReply = true
    sync.edit((s) => ({ ...salary(s.income.grossAnnual + 1)(s) }))
    await sync.flush()
    await sync.sync()
    expect(cloud.row!.state.income.grossAnnual).toBe(2)
    expect(sync.getSnapshot().state.income.grossAnnual).toBe(2)
  })

  it("with no cloud row, uploads only a budget the user has edited", async () => {
    const empty = fakeCloud()
    await createBudgetSync(empty.store, fakeCache({ state: createDefaultState(), rev: null, dirty: false })).sync()
    expect(empty.row).toBeNull()
    const cloud = fakeCloud()
    await createBudgetSync(cloud.store, fakeCache({ state: saved(5), rev: null, dirty: false })).sync()
    expect(cloud.row!.state.income.grossAnnual).toBe(5)
  })

  it("ignores an edit that returns the same state", async () => {
    const cloud = fakeCloud()
    const cache = fakeCache()
    const sync = createBudgetSync(cloud.store, cache)
    await sync.sync()
    sync.edit((s) => s)
    await sync.flush()
    expect(cache.value).toBeNull()
    expect(cloud.row).toBeNull()
  })

  it("loads old saves and keeps fields it no longer knows", () => {
    const s = normalizeState({ totalBalance: 12, items: [{ id: "a" }], goals: { savingsTarget: 9 } }) as unknown as Record<string, unknown>
    expect(s).toMatchObject({ totalBalance: 12, items: [{ id: "a" }], goals: { savingsTarget: 9 } })
  })
})
