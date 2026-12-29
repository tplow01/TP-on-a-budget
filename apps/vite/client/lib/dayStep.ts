export type View = "day" | "week" | "month"

/** One day, week or month either way, never past `today`. Months are counted from the 1st, so the 31st cannot skip or stay put. */
export function stepDate(from: Date, view: View, dir: 1 | -1, today: Date): Date {
  const y = from.getFullYear()
  const m = from.getMonth()
  const d = from.getDate()
  const next =
    view === "month"
      ? new Date(y, m + dir, Math.min(d, new Date(y, m + dir + 1, 0).getDate()))
      : new Date(y, m, d + dir * (view === "week" ? 7 : 1))
  return next > today ? today : next
}
