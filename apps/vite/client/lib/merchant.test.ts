import { describe, expect, it } from "vitest"
import { merchantKey } from "./merchant"

const key = (name: string | null, merchant_name: string | null = null) => merchantKey({ name, merchant_name })

describe("merchantKey", () => {
  it("strips card-processor prefixes", () => {
    expect(key("SQ *BLUE BOTTLE COFFEE")).toBe("Blue Bottle Coffee")
    expect(key("TST* Sweetgreen")).toBe("Sweetgreen")
    expect(key("SP LOFTMAGAZINE")).toBe("Loftmagazine")
    expect(key("PAYPAL *SPOTIFY")).toBe("Spotify")
  })
  it("folds Amazon variants into one merchant", () => {
    expect(key("AMZN Mktp US*2K4AB1")).toBe("Amazon")
    expect(key("AMAZON.COM*1X2Y3")).toBe("Amazon")
  })
  it("strips store numbers and everything after them", () => {
    expect(key("Blue Bottle #123 SAN FRANCISCO CA")).toBe("Blue Bottle")
    expect(key("Shop 42")).toBe("Shop")
    expect(key("Trader Joes #55")).toBe("Trader Joes")
  })
  it("prefers merchant_name and falls back to Unknown", () => {
    expect(key("SQ *SOMETHING ELSE", "Blue Bottle")).toBe("Blue Bottle")
    expect(key(null)).toBe("Unknown")
    expect(key("")).toBe("Unknown")
  })
  it("keeps short brands upper-case but title-cases long all-caps words", () => {
    expect(key("CVS PHARMACY")).toBe("CVS Pharmacy")
    expect(key("AT&T")).toBe("AT&T")
  })
})
