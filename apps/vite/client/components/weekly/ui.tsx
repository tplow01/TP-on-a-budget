import { fmt, fmt2 } from "../../lib/budget"
import type { SPEND_GROUPS } from "../../lib/spendGroups"

/** For headline figures; lists use fmt2. */
export const money = (n: number) => (Math.round(n * 100) % 100 ? fmt2(n) : fmt(n))
export const label = "font-label text-label font-extrabold uppercase tracking-[0.08em]"
export const button = "ds-button w-full border border-line bg-card"
export const primary = "ds-button ds-button-primary w-full border border-line"
export const groupName = (g: (typeof SPEND_GROUPS)[number]) => (g.id === "home" ? "Home (not bills)" : g.name)
export const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })

export function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between border border-line">
      <button type="button" aria-label="Lower by $10" onClick={() => onChange(Math.max(10, value - 10))} className="size-14 border-r border-line font-display text-amount font-black">−</button>
      <p aria-live="polite" className="font-display text-figure font-black leading-none tabular-nums">{money(value)}</p>
      <button type="button" aria-label="Raise by $10" onClick={() => onChange(value + 10)} className="size-14 border-l border-line font-display text-amount font-black">+</button>
    </div>
  )
}

/** A typed dollar amount; empty means none. */
export function AmountInput({ value, onChange, name }: { value: number; onChange: (n: number) => void; name: string }) {
  return (
    <span className="flex items-center justify-center border border-line bg-popover py-ds-sm font-display text-figure font-black focus-within:outline focus-within:outline-[3px] focus-within:outline-foreground">
      $
      <input
        aria-label={name}
        inputMode="numeric"
        value={value || ""}
        placeholder="0"
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "").slice(0, 5)))}
        className="bg-transparent tabular-nums outline-none"
        style={{ width: `${String(value || 0).length + 0.4}ch` }}
      />
    </span>
  )
}
