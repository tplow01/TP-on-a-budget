import { beforeEach, describe, expect, it, vi } from "vitest"

const getUser = vi.fn()
const result = vi.fn()
vi.mock("./supabase", () => ({
  supabase: {
    auth: { getUser: () => getUser() },
    from: () => ({ upsert: () => result(), delete: () => ({ eq: () => result() }) }),
  },
}))

const { setCategoryOverride } = await import("./transactions")
const { setMerchantRule } = await import("./rules")

const saves = {
  "override upsert": () => setCategoryOverride("t1", "coffee"),
  "override delete": () => setCategoryOverride("t1", null),
  "rule upsert": () => setMerchantRule("Blue Bottle", "coffee"),
  "rule delete": () => setMerchantRule("Blue Bottle", null),
}

beforeEach(() => {
  getUser.mockResolvedValue({ data: { user: { id: "u" } }, error: null })
  result.mockResolvedValue({ error: null })
})

describe.each(Object.entries(saves))("%s", (_name, save) => {
  it("resolves when Supabase accepts it", async () => {
    await expect(save()).resolves.toBeUndefined()
  })
  it("rejects when Supabase returns an error", async () => {
    result.mockResolvedValue({ error: new Error("denied") })
    await expect(save()).rejects.toThrow("denied")
  })
})

it("rejects rather than silently skipping when signed out", async () => {
  getUser.mockResolvedValue({ data: { user: null }, error: null })
  await expect(setCategoryOverride("t1", "coffee")).rejects.toThrow()
  await expect(setMerchantRule("Blue Bottle", "coffee")).rejects.toThrow()
})
