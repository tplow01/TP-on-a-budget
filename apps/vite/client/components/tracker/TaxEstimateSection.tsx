import { Info } from "lucide-react"
import { fmt, pct, type BudgetState, type Summary } from "../../lib/budget"
import type { BudgetActions } from "../../hooks/useBudget"
import { NumberInput, Toggle } from "../budget/fields"

interface Props {
  state: BudgetState
  summary: Summary
  actions: BudgetActions
}

export function TaxEstimateSection({ state, summary, actions }: Props) {
  const inc = state.income
  const b = summary.income
  const diff = inc.overrideMonthly - b.estimatedNetMonthly

  return (
    <section className="rounded-lg border border-line bg-card">
      <div aria-hidden="true" className="deed-band bg-[hsl(24.4_48.7%_36.7%)]" />
      <h3 className="px-5 pt-5 font-label text-[15px] font-extrabold uppercase tracking-[0.06em]">Tax estimate</h3>

      <div className="grid grid-cols-2 gap-ds-md p-5">
        <label className="ds-field col-span-2">
          <span className="ds-field-label">Gross annual salary</span>
          <NumberInput value={inc.grossAnnual} onChange={(v) => actions.updateIncome({ grossAnnual: v })} prefix="$" suffix="/yr" />
        </label>
        <label className="ds-field">
          <span className="ds-field-label">401(k)</span>
          <NumberInput value={inc.retirementPct} onChange={(v) => actions.updateIncome({ retirementPct: v })} suffix="%" />
        </label>
        <label className="ds-field">
          <span className="ds-field-label">State tax</span>
          <NumberInput value={inc.stateTaxPct} onChange={(v) => actions.updateIncome({ stateTaxPct: v })} suffix="%" />
        </label>
        <label className="ds-field">
          <span className="ds-field-label">Pre-tax deductions</span>
          <NumberInput value={inc.preTaxDeductionsMonthly} onChange={(v) => actions.updateIncome({ preTaxDeductionsMonthly: v })} prefix="$" suffix="/mo" />
        </label>
        <label className="ds-field">
          <span className="ds-field-label">Post-tax deductions</span>
          <NumberInput value={inc.postTaxDeductionsMonthly} onChange={(v) => actions.updateIncome({ postTaxDeductionsMonthly: v })} prefix="$" suffix="/mo" />
        </label>
      </div>

      <dl className="mx-5 mb-5 border-t border-line-soft pt-ds-sm">
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Gross monthly</dt>
          <dd className="font-caption text-[15px]">{fmt(b.grossMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">401(k) contribution</dt>
          <dd className="font-caption text-[15px]">−{fmt(b.retirementMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Pre-tax deductions</dt>
          <dd className="font-caption text-[15px]">−{fmt(b.preTaxMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Federal income tax</dt>
          <dd className="font-caption text-[15px]">−{fmt(b.federalMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Social Security & Medicare</dt>
          <dd className="font-caption text-[15px]">−{fmt(b.ficaMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">State & local tax</dt>
          <dd className="font-caption text-[15px]">−{fmt(b.stateMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Post-tax deductions</dt>
          <dd className="font-caption text-[15px]">−{fmt(b.postTaxMonthly)}</dd>
        </div>
        <div className="mt-ds-sm flex items-baseline justify-between border-t border-line-soft pt-ds-sm">
          <dt className="font-label text-label">Estimated take-home</dt>
          <dd className="font-display text-[28px] font-black">{fmt(b.estimatedNetMonthly)}</dd>
        </div>
        <p className="mt-ds-xs text-right font-body text-caption text-muted-foreground">Effective tax rate {pct(b.effectiveTaxRate)}</p>
      </dl>

      <div className="mx-5 flex items-center gap-ds-md border-t border-line-soft py-ds-md">
        <div className="flex-1">
          <h3 className="font-label text-label">Use my real payslip</h3>
          <p className="font-body text-[14px] leading-snug text-muted-foreground">Once you know your actual net pay, override the estimate.</p>
        </div>
        <Toggle
          checked={inc.overrideEnabled}
          label="Use payslip figure"
          onChange={(v) =>
            actions.updateIncome({
              overrideEnabled: v,
              overrideMonthly: v && inc.overrideMonthly === 0 ? Math.round(b.estimatedNetMonthly) : inc.overrideMonthly,
            })
          }
        />
      </div>
      {inc.overrideEnabled ? (
        <div className="mx-5 border-t border-line-soft py-ds-md">
          <label className="ds-field">
            <span className="ds-field-label">Monthly net pay</span>
            <NumberInput value={inc.overrideMonthly} onChange={(v) => actions.updateIncome({ overrideMonthly: v })} prefix="$" suffix="/mo" />
          </label>
          <p className="mt-ds-sm font-body text-caption text-muted-foreground">
            <span className="font-caption">{diff >= 0 ? "+" : "−"}{fmt(Math.abs(diff))}</span> vs. estimate — the budget now uses this figure.
          </p>
        </div>
      ) : null}

      <div className="mx-5 flex gap-ds-sm border-t border-line-soft py-ds-md text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" strokeWidth={2.5} />
        <p className="font-body text-[14px] leading-snug">
          Estimate uses 2025 US federal brackets for a single filer with the standard deduction, FICA, and a flat state rate. It's a planning guide, not tax advice.
        </p>
      </div>
    </section>
  )
}
