import { describe, expect, it } from "vitest"
import { stepDate } from "./dayStep"

const today = new Date(2026, 11, 29)

describe("stepDate", () => {
  it("leaves the month when stepping from the 31st, clamping the day", () => {
    expect(stepDate(new Date(2026, 9, 31), "month", -1, today)).toEqual(new Date(2026, 8, 30))
    expect(stepDate(new Date(2026, 0, 31), "month", 1, today)).toEqual(new Date(2026, 1, 28))
  })

  it("steps days and weeks across months", () => {
    expect(stepDate(new Date(2026, 11, 1), "day", -1, today)).toEqual(new Date(2026, 10, 30))
    expect(stepDate(new Date(2026, 11, 1), "week", -1, today)).toEqual(new Date(2026, 10, 24))
  })

  it("never lands in the future", () => {
    expect(stepDate(new Date(2026, 10, 30), "month", 1, today)).toEqual(today)
  })
})
