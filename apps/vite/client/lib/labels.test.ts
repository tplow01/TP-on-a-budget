import { describe, expect, it } from "vitest"
import { CATEGORIES } from "./budget"
import { LABELS, bandOf, isLabelId, plaidLabel } from "./labels"

const t = (pfc_primary: string | null, pfc_detailed: string | null, merchant_name: string | null = null) => ({
  pfc_primary,
  pfc_detailed,
  merchant_name,
  name: null as string | null,
})

describe("labels", () => {
  it("every label belongs to one of the seven bands", () => {
    const bands = new Set(CATEGORIES.map((c) => c.id))
    for (const l of LABELS) expect(bands.has(l.band)).toBe(true)
    expect(bandOf("coffee")).toBe("food")
    expect(isLabelId("coffee")).toBe(true)
    expect(isLabelId("food")).toBe(false)
  })
  it("maps food and drink detail codes", () => {
    expect(plaidLabel(t("FOOD_AND_DRINK", "FOOD_AND_DRINK_COFFEE"))).toBe("coffee")
    expect(plaidLabel(t("FOOD_AND_DRINK", "FOOD_AND_DRINK_GROCERIES"))).toBe("groceries")
    expect(plaidLabel(t("FOOD_AND_DRINK", "FOOD_AND_DRINK_RESTAURANT"))).toBe("eating_out")
  })
  it("maps transport, rent, utilities, insurance, fees, gym", () => {
    expect(plaidLabel(t("TRANSPORTATION", "TRANSPORTATION_TAXIS_AND_RIDE_SHARES"))).toBe("transport")
    expect(plaidLabel(t("RENT_AND_UTILITIES", "RENT_AND_UTILITIES_RENT"))).toBe("rent")
    expect(plaidLabel(t("RENT_AND_UTILITIES", "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY"))).toBe("utilities")
    expect(plaidLabel(t("RENT_AND_UTILITIES", "RENT_AND_UTILITIES_INTERNET_AND_CABLE"))).toBe("phone_internet")
    expect(plaidLabel(t("RENT_AND_UTILITIES", "RENT_AND_UTILITIES_TELEPHONE"))).toBe("phone_internet")
    expect(plaidLabel(t("GENERAL_SERVICES", "GENERAL_SERVICES_INSURANCE"))).toBe("insurance")
    expect(plaidLabel(t("BANK_FEES", "BANK_FEES_OVERDRAFT_FEES"))).toBe("fees")
    expect(plaidLabel(t("PERSONAL_CARE", "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS"))).toBe("gym")
  })
  it("a DoorDash or Uber Eats merchant maps to delivery whatever Plaid says", () => {
    expect(plaidLabel(t("FOOD_AND_DRINK", "FOOD_AND_DRINK_RESTAURANT", "DoorDash"))).toBe("delivery")
    expect(plaidLabel({ ...t("FOOD_AND_DRINK", null), merchant_name: null, name: "UBER EATS help.uber.com" })).toBe("delivery")
  })
  it("returns null for things that are not spending", () => {
    expect(plaidLabel(t("LOAN_PAYMENTS", "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT"))).toBeNull()
    expect(plaidLabel(t("INCOME", "INCOME_WAGES"))).toBeNull()
    expect(plaidLabel(t("TRANSFER_IN", "TRANSFER_IN_DEPOSIT"))).toBeNull()
  })
  it("an unknown or missing primary returns unsorted", () => {
    expect(plaidLabel(t("SOMETHING_NEW", null))).toBe("unsorted")
    expect(plaidLabel(t(null, null))).toBe("unsorted")
  })
})

describe("known merchants", () => {
  it("fixes common Plaid misses but leaves income and transfers alone", () => {
    expect(plaidLabel({ pfc_primary: "GENERAL_MERCHANDISE", pfc_detailed: null, merchant_name: "Whole Foods", name: null })).toBe("groceries")
    expect(plaidLabel({ pfc_primary: "ENTERTAINMENT", pfc_detailed: null, merchant_name: "Planet Fitness", name: null })).toBe("gym")
    expect(plaidLabel({ pfc_primary: "TRANSFER_IN", pfc_detailed: null, merchant_name: "Uber", name: null })).toBeNull()
    expect(plaidLabel({ pfc_primary: "FOOD_AND_DRINK", pfc_detailed: null, merchant_name: "Uber Eats", name: null })).toBe("delivery")
  })
})
