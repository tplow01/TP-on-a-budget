import { Info } from "lucide-react"
import { estimateIncome, fmt, pct, type BudgetState } from "../../lib/budget"
import type { BudgetActions } from "../../hooks/useBudget"
import { NumberInput, Toggle } from "../budget/fields"

interface Props {
  state: BudgetState
  actions: BudgetActions
}

export function TaxEstimateSection({ state, actions }: Props) {
  const inc = state.income
  const b = estimateIncome(inc)
  const diff = inc.overrideMonthly - b.estimatedNetMonthly

  return (
    <section className=" border border-line bg-card">
      <div aria-hidden="true" className="deed-band bg-accent" />
      <h3 className="px-5 pt-5 card-title">Tax estimate</h3>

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
          <dd className="font-caption text-row tabular-nums">{fmt(b.grossMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">401(k) contribution</dt>
          <dd className="font-caption text-row tabular-nums">−{fmt(b.retirementMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Pre-tax deductions</dt>
          <dd className="font-caption text-row tabular-nums">−{fmt(b.preTaxMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Federal income tax</dt>
          <dd className="font-caption text-row tabular-nums">−{fmt(b.federalMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Social Security & Medicare</dt>
          <dd className="font-caption text-row tabular-nums">−{fmt(b.ficaMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">State & local tax</dt>
          <dd className="font-caption text-row tabular-nums">−{fmt(b.stateMonthly)}</dd>
        </div>
        <div className="flex justify-between py-1">
          <dt className="font-body text-body">Post-tax deductions</dt>
          <dd className="font-caption text-row tabular-nums">−{fmt(b.postTaxMonthly)}</dd>
        </div>
        <div className="mt-ds-sm flex items-baseline justify-between border-t border-line-soft pt-ds-sm">
          <dt className="font-label text-label">Estimated take-home</dt>
          <dd className="font-display text-amount font-black tabular-nums">{fmt(b.estimatedNetMonthly)}</dd>
        </div>
        <p className="mt-ds-xs text-right font-body text-caption text-muted-foreground">Effective tax rate {pct(b.effectiveTaxRate)}</p>
      </dl>

      <div className="mx-5 flex items-center gap-ds-md border-t border-line-soft py-ds-md">
        <div className="flex-1">
          <h3 className="font-label text-label">Compare my real payslip</h3>
          <p className="font-body text-row leading-snug text-muted-foreground">Once you know your actual net pay, see how far off the estimate is.</p>
        </div>
        <Toggle
          checked={inc.overrideEnabled}
          label="Compare with payslip"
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
            {diff >= 0 ? "+" : "−"}{fmt(Math.abs(diff))} vs. the estimate.
          </p>
        </div>
      ) : null}

      <div className="mx-5 flex gap-ds-sm border-t border-line-soft py-ds-md text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" strokeWidth={2.5} />
        <p className="font-body text-row leading-snug">
          Estimate uses 2026 US federal brackets for a single filer with the standard deduction, FICA, and a flat state rate. It's a planning guide, not tax advice.
        </p>
      </div>
    </section>
  )
}
