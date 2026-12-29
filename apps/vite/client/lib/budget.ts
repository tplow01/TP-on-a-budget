import type { WeeklyBudget } from "./weekly"

/**
 * Core budget model.
 *
 * Everything here is pure (no React, no storage) so it can be reused by a
 * server or tests.
 */

export const CURRENCY = "USD"
export const LOCALE = "en-US"

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/** How often your paycheck lands. Semimonthly = the 15th and the last day of the month. */
export type PayFrequency = "weekly" | "fortnightly" | "semimonthly" | "monthly"

export type CategoryId = "fixed" | "variable" | "food" | "lifestyle" | "health" | "transfers" | "buffer"

export interface IncomeSettings {
  grossAnnual: number
  /** 401(k) contribution as a % of gross salary (pre-tax). */
  retirementPct: number
  /** Flat state + local income tax estimate, %. */
  stateTaxPct: number
  /** Health insurance, HSA, FSA etc. — reduces taxable income. */
  preTaxDeductionsMonthly: number
  /** Union dues, Roth, garnishments etc. */
  postTaxDeductionsMonthly: number
  /** When true, use the real payslip figure instead of the estimate. */
  overrideEnabled: boolean
  overrideMonthly: number
  payFrequency: PayFrequency
  /** Any past or upcoming payday (YYYY-MM-DD); not used for semimonthly. */
  nextPayday: string
}

/** Saved JSON may also hold fields from older versions (items, goals…); they pass through untouched. */
export interface BudgetState {
  version: 1
  income: IncomeSettings
  updatedAt: string
  /** The weekly budget; absent until set up. */
  weekly?: WeeklyBudget
}

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

export interface CategoryMeta {
  id: CategoryId
  name: string
  tagline: string
  /** Property-group colour band classes (full literal strings for Tailwind). */
  band: string
  bandText: string
}

export const CATEGORIES: CategoryMeta[] = [
  { id: "fixed", name: "Fixed bills", tagline: "Rent, insurance — same amount every time", band: "bg-secondary", bandText: "text-secondary-foreground" },
  { id: "variable", name: "Variable bills", tagline: "PG&E, water, wifi, phone — amount changes", band: "bg-[hsl(262_55%_55%)]", bandText: "text-primary-foreground" },
  { id: "food", name: "Food", tagline: "Groceries, lunches, takeaway", band: "bg-accent", bandText: "text-accent-foreground" },
  { id: "lifestyle", name: "Lifestyle", tagline: "Going out, transport, subscriptions, trips", band: "bg-[hsl(325.9_63.3%_52%)]", bandText: "text-primary-foreground" },
  { id: "health", name: "Health & wellness", tagline: "Gym, dental, prescriptions", band: "bg-success", bandText: "text-success-foreground" },
  { id: "transfers", name: "Venmo & Zelle", tagline: "Peer-to-peer sends — recategorise once you know what they were for", band: "bg-[hsl(199_60%_45%)]", bandText: "text-primary-foreground" },
  { id: "buffer", name: "Buffer", tagline: "A cushion for the unexpected", band: "bg-warning", bandText: "text-warning-foreground" },
]

export const categoryById = (id: CategoryId) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]

/* ------------------------------------------------------------------ */
/* Income estimate (2026 US federal, single filer, standard deduction) */
/* ------------------------------------------------------------------ */

const STANDARD_DEDUCTION = 16100
const RETIREMENT_LIMIT = 24500
const SS_WAGE_BASE = 184500
const FEDERAL_BRACKETS: Array<[number, number]> = [
  [12400, 0.1],
  [50400, 0.12],
  [105700, 0.22],
  [201775, 0.24],
  [256225, 0.32],
  [640600, 0.35],
  [Infinity, 0.37],
]

function federalTax(taxable: number) {
  let tax = 0
  let prev = 0
  for (const [cap, rate] of FEDERAL_BRACKETS) {
    if (taxable > prev) tax += (Math.min(taxable, cap) - prev) * rate
    prev = cap
  }
  return tax
}

export interface IncomeBreakdown {
  grossMonthly: number
  retirementMonthly: number
  preTaxMonthly: number
  federalMonthly: number
  ficaMonthly: number
  stateMonthly: number
  postTaxMonthly: number
  estimatedNetMonthly: number
  effectiveTaxRate: number
}

export function estimateIncome(inc: IncomeSettings): IncomeBreakdown {
  const gross = Math.max(0, inc.grossAnnual)
  const retirement = Math.min(gross * (Math.max(0, inc.retirementPct) / 100), RETIREMENT_LIMIT)
  const preTax = Math.max(0, inc.preTaxDeductionsMonthly) * 12
  const postTax = Math.max(0, inc.postTaxDeductionsMonthly) * 12

  const federal = federalTax(Math.max(0, gross - retirement - preTax - STANDARD_DEDUCTION))
  const ficaBase = Math.max(0, gross - preTax)
  const fica = Math.min(ficaBase, SS_WAGE_BASE) * 0.062 + ficaBase * 0.0145 + Math.max(0, ficaBase - 200000) * 0.009
  const state = Math.max(0, gross - retirement - preTax) * (Math.max(0, inc.stateTaxPct) / 100)

  const net = gross - retirement - preTax - federal - fica - state - postTax
  return {
    grossMonthly: gross / 12,
    retirementMonthly: retirement / 12,
    preTaxMonthly: preTax / 12,
    federalMonthly: federal / 12,
    ficaMonthly: fica / 12,
    stateMonthly: state / 12,
    postTaxMonthly: postTax / 12,
    estimatedNetMonthly: Math.max(0, net / 12),
    effectiveTaxRate: gross > 0 ? (federal + fica + state) / gross : 0,
  }
}

export const emptyCuts = (): Record<CategoryId, number> => ({ fixed: 0, variable: 0, food: 0, lifestyle: 0, health: 0, transfers: 0, buffer: 0 })

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

const money0 = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, maximumFractionDigits: 0 })
const money2 = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const fmt = (n: number) => money0.format(Math.round(n) || 0)
export const fmt2 = (n: number) => money2.format(n || 0)
export const pct = (n: number) => (Number.isFinite(n) ? `${Math.round(n * 100)}%` : "—")

/* ------------------------------------------------------------------ */
/* Defaults                                                            */
/* ------------------------------------------------------------------ */

/** New users start blank — every figure is theirs to fill in. */
export function createDefaultState(): BudgetState {
  return {
    version: 1,
    income: {
      grossAnnual: 0,
      retirementPct: 0,
      stateTaxPct: 0,
      preTaxDeductionsMonthly: 0,
      postTaxDeductionsMonthly: 0,
      overrideEnabled: false,
      overrideMonthly: 0,
      payFrequency: "fortnightly",
      nextPayday: "",
    },
    updatedAt: new Date().toISOString(),
  }
}

/** Merge possibly-partial persisted data onto defaults so old saves never crash. */
export function normalizeState(raw: unknown): BudgetState {
  const def = createDefaultState()
  if (!raw || typeof raw !== "object") return def
  const r = raw as Partial<BudgetState>
  return { ...def, ...r, version: 1, income: { ...def.income, ...(r.income ?? {}) } }
}
