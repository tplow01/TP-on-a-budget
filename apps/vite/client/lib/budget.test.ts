import { describe, expect, it } from "vitest"
import { createDefaultState, estimateIncome } from "./budget"

const inc = (o: object) => ({ ...createDefaultState().income, ...o })

describe("estimateIncome (2026 single filer)", () => {
  it("uses the 2026 deduction and brackets", () => {
    // 100000 - 16100 = 83900 → 1240 + 4560 + 7370
    expect(estimateIncome(inc({ grossAnnual: 100_000 })).federalMonthly * 12).toBeCloseTo(13170, 2)
  })
  it("caps 401(k) at 24500 and Social Security wages at 184500", () => {
    const r = estimateIncome(inc({ grossAnnual: 300_000, retirementPct: 20 }))
    expect(r.retirementMonthly * 12).toBeCloseTo(24500, 2)
    expect(r.ficaMonthly * 12).toBeCloseTo(184500 * 0.062 + 300_000 * 0.0145 + 100_000 * 0.009, 2)
  })
})
