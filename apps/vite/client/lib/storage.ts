import type { SupabaseClient } from "@supabase/supabase-js"
import { normalizeState, type BudgetState } from "./budget"

/** `rev` identifies the exact cloud copy (the raw `updated_at` string). */
export interface CloudBudget {
  state: BudgetState
  rev: string
}

/** The cloud copy changed since we read it. Not a network failure. */
export class SaveConflict extends Error {}

/**
 * Remote persistence adapter. `useBudget(store)` loads from and saves to this.
 * Pass `null` to run local-only. A device cache in localStorage is always kept
 * so the app opens instantly and works offline.
 */
export interface BudgetStore {
  load(): Promise<CloudBudget | null>
  /** Writes only over the copy named by `rev` (null = no row yet) and returns the new rev. */
  save(state: BudgetState, rev: string | null): Promise<string>
  clear(): Promise<void>
}

/* ------------------------------------------------------------------ */
/* Device cache (localStorage)                                         */
/* ------------------------------------------------------------------ */

const KEY = "budgetopoly:v1"
const META_KEY = `${KEY}:sync`

export interface CacheMeta {
  /** The cloud copy this one is based on. */
  rev: string | null
  /** Holds edits the cloud has not got. */
  dirty: boolean
}

export type CachedBudget = CacheMeta & { state: BudgetState }

export interface BudgetCache {
  read(): CachedBudget | null
  write(state: BudgetState, meta: CacheMeta): void
}

export const localCache: BudgetCache = {
  read() {
    try {
      const raw = window.localStorage.getItem(KEY)
      if (!raw) return null
      const meta = JSON.parse(window.localStorage.getItem(META_KEY) ?? "null") as Partial<CacheMeta> | null
      return { state: normalizeState(JSON.parse(raw)), rev: meta?.rev ?? null, dirty: meta?.dirty === true }
    } catch {
      return null
    }
  },
  write(state, { rev, dirty }) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state))
      window.localStorage.setItem(META_KEY, JSON.stringify({ rev, dirty }))
    } catch {
      /* storage full or unavailable — ignore */
    }
  },
}

export function clearLocalBudget() {
  try {
    for (const key of [KEY, META_KEY, "budget:balance", "budget:lastUsed"]) window.localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/* Supabase                                                            */
/* ------------------------------------------------------------------ */

/** One row per user in `public.budgets` (see apps/vite/supabase/schema.sql). */
export function createSupabaseStore(client: SupabaseClient, userId: string): BudgetStore {
  return {
    async load() {
      const { data, error } = await client.from("budgets").select("data, updated_at").eq("user_id", userId).maybeSingle()
      if (error) throw error
      if (!data) return null
      return { state: normalizeState({ ...(data.data as object), updatedAt: data.updated_at }), rev: data.updated_at as string }
    },
    async save(state, rev) {
      const row = { data: state, updated_at: state.updatedAt }
      const { data, error } =
        rev === null
          ? await client.from("budgets").insert({ user_id: userId, ...row }).select("updated_at")
          : await client.from("budgets").update(row).eq("user_id", userId).eq("updated_at", rev).select("updated_at")
      if (error) {
        if (error.code === "23505") throw new SaveConflict()
        throw error
      }
      if (!data?.length) throw new SaveConflict()
      return data[0].updated_at as string
    },
    async clear() {
      const { error } = await client.from("budgets").delete().eq("user_id", userId)
      if (error) throw error
    },
  }
}
