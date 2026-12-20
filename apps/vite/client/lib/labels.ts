import type { CategoryId } from "./budget"
import type { Txn } from "./transactions"

/** What a purchase was for. Each label rolls up into one of the seven Monopoly bands. */
export type LabelId =
  | "rent"
  | "insurance"
  | "loans"
  | "government"
  | "fees"
  | "utilities"
  | "phone_internet"
  | "groceries"
  | "eating_out"
  | "coffee"
  | "delivery"
  | "going_out"
  | "transport"
  | "travel"
  | "shopping"
  | "entertainment"
  | "home"
  | "services"
  | "gym"
  | "medical"
  | "personal_care"
  | "sent_to_people"
  | "unsorted"

export interface LabelMeta {
  id: LabelId
  name: string
  band: CategoryId
}

export const LABELS: LabelMeta[] = [
  { id: "rent", name: "Rent", band: "fixed" },
  { id: "insurance", name: "Insurance", band: "fixed" },
  { id: "loans", name: "Loan payments", band: "fixed" },
  { id: "government", name: "Taxes & giving", band: "fixed" },
  { id: "fees", name: "Fees & interest", band: "fixed" },
  { id: "utilities", name: "Utilities", band: "variable" },
  { id: "phone_internet", name: "Phone & internet", band: "variable" },
  { id: "groceries", name: "Groceries", band: "food" },
  { id: "eating_out", name: "Eating out", band: "food" },
  { id: "coffee", name: "Coffee", band: "food" },
  { id: "delivery", name: "Delivery", band: "food" },
  { id: "going_out", name: "Going out", band: "lifestyle" },
  { id: "transport", name: "Transport", band: "lifestyle" },
  { id: "travel", name: "Travel", band: "lifestyle" },
  { id: "shopping", name: "Shopping", band: "lifestyle" },
  { id: "entertainment", name: "Entertainment", band: "lifestyle" },
  { id: "home", name: "Home", band: "lifestyle" },
  { id: "services", name: "Services", band: "lifestyle" },
  { id: "gym", name: "Gym & fitness", band: "health" },
  { id: "medical", name: "Medical", band: "health" },
  { id: "personal_care", name: "Personal care", band: "health" },
  { id: "sent_to_people", name: "Sent to people", band: "transfers" },
  { id: "unsorted", name: "Unsorted", band: "buffer" },
]

const BY_ID = new Map(LABELS.map((l) => [l.id, l]))
export const labelById = (id: LabelId): LabelMeta => BY_ID.get(id)!
export const bandOf = (id: LabelId): CategoryId => labelById(id).band
export const isLabelId = (s: string): s is LabelId => BY_ID.has(s as LabelId)

/** The label a legacy band-level override resolves to when Plaid's own label is in a different band. */
export const BAND_DEFAULT_LABEL: Record<CategoryId, LabelId> = {
  fixed: "rent",
  variable: "utilities",
  food: "eating_out",
  lifestyle: "shopping",
  health: "personal_care",
  transfers: "sent_to_people",
  buffer: "unsorted",
}

const DELIVERY = /doordash|uber ?eats|grubhub|postmates|seamless|caviar/i

/** Plaid detailed code → label. Anything not listed falls back to the primary category. */
const DETAIL: Record<string, LabelId | null> = {
  FOOD_AND_DRINK_COFFEE: "coffee",
  FOOD_AND_DRINK_GROCERIES: "groceries",
  FOOD_AND_DRINK_RESTAURANT: "eating_out",
  FOOD_AND_DRINK_FAST_FOOD: "eating_out",
  FOOD_AND_DRINK_VENDING_MACHINES: "eating_out",
  FOOD_AND_DRINK_BEER_WINE_AND_LIQUOR: "going_out",
  TRANSPORTATION_TAXIS_AND_RIDE_SHARES: "transport",
  TRANSPORTATION_GAS: "transport",
  TRANSPORTATION_PARKING: "transport",
  TRANSPORTATION_PUBLIC_TRANSIT: "transport",
  TRANSPORTATION_TOLLS: "transport",
  TRANSPORTATION_BIKES_AND_SCOOTERS: "transport",
  ENTERTAINMENT_SPORTING_EVENTS_AMUSEMENT_PARKS_AND_MUSEUMS: "going_out",
  ENTERTAINMENT_CASINOS_AND_GAMBLING: "going_out",
  RENT_AND_UTILITIES_RENT: "rent",
  RENT_AND_UTILITIES_MORTGAGE: "rent",
  RENT_AND_UTILITIES_INTERNET_AND_CABLE: "phone_internet",
  RENT_AND_UTILITIES_TELEPHONE: "phone_internet",
  GENERAL_SERVICES_INSURANCE: "insurance",
  PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS: "gym",
  LOAN_PAYMENTS_CREDIT_CARD_PAYMENT: null,
}

const PRIMARY: Record<string, LabelId | null> = {
  INCOME: null,
  TRANSFER_IN: null,
  TRANSFER_OUT: null,
  RENT_AND_UTILITIES: "utilities",
  LOAN_PAYMENTS: "loans",
  BANK_FEES: "fees",
  GOVERNMENT_AND_NON_PROFIT: "government",
  FOOD_AND_DRINK: "eating_out",
  MEDICAL: "medical",
  PERSONAL_CARE: "personal_care",
  ENTERTAINMENT: "entertainment",
  TRAVEL: "travel",
  TRANSPORTATION: "transport",
  GENERAL_MERCHANDISE: "shopping",
  GENERAL_SERVICES: "services",
  HOME_IMPROVEMENT: "home",
}

/**
 * Plaid's own guess at what a purchase was for. null = not spending (income, transfers, card payments).
 * Peer-app payments (Venmo etc.) are Plaid TRANSFER_OUT, so they are null here and handled by the caller.
 */
export function plaidLabel(t: Pick<Txn, "pfc_primary" | "pfc_detailed" | "name" | "merchant_name">): LabelId | null {
  if (DELIVERY.test(`${t.merchant_name ?? ""} ${t.name ?? ""}`)) return "delivery"
  if (t.pfc_detailed && t.pfc_detailed in DETAIL) return DETAIL[t.pfc_detailed]
  const p = t.pfc_primary ?? "OTHER"
  return p in PRIMARY ? PRIMARY[p] : "unsorted"
}
