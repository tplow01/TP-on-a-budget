import { useMemo, useRef, useState } from "react"

export interface ChartPoint { day: string; total: number }
export interface ChartLine { values: number[]; className: string }

interface Props {
  points: ChartPoint[]
  /** Days strictly before this are drawn dashed: rebuilt from transactions, not measured. */
  estimatedBefore?: string
  /** A dashed reference curve the same length as `points` (e.g. your usual spending pace). */
  reference?: number[] | null
  /** Extra solid lines on the same scale, same length as `points` (split view). When set, the main line is not drawn. */
  lines?: ChartLine[]
  height?: number
  className?: string
  ariaLabel?: string
  /** Called with the scrubbed index, or null when the finger/cursor lifts. */
  onScrub?: (index: number | null) => void
}

const W = 320
const PAD = 14
const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })

export function LineChart({ points, estimatedBefore, reference, lines, height = 210, className, ariaLabel = "Balance history", onScrub }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number | null>(null)
  const H = height

  const geo = useMemo(() => {
    const all = [...points.map((p) => p.total), ...(reference ?? []), ...(lines?.flatMap((l) => l.values) ?? [])]
    const min = Math.min(...all)
    const max = Math.max(...all)
    const span = max - min || 1
    const x = (i: number) => PAD + (points.length <= 1 ? 0.5 : i / (points.length - 1)) * (W - PAD * 2)
    const y = (v: number) => (max === min ? H / 2 : H - PAD - ((v - min) / span) * (H - PAD * 2 - 10))
    return { x, y, min, max }
  }, [points, reference, lines, H])

  if (points.length < 2) return <p className="font-body text-caption text-muted-foreground">History starts today</p>

  const coords = points.map((p, i) => [geo.x(i), geo.y(p.total)] as const)
  const cut = estimatedBefore ? Math.max(0, points.findIndex((p) => p.day >= estimatedBefore)) : 0
  const str = (cs: ReadonlyArray<readonly [number, number]>) => cs.map(([x, y]) => `${x},${y}`).join(" ")
  const est = cut > 0 ? str(coords.slice(0, cut + 1)) : ""
  const real = str(coords.slice(cut))
  const refPts = reference ? str(reference.map((v, i) => [geo.x(i), geo.y(v)] as const)) : ""
  const shown = active ?? points.length - 1
  const [dx, dy] = coords[shown]

  const at = (clientX: number) => {
    const r = box.current!.getBoundingClientRect()
    const i = Math.round(((clientX - r.left) / r.width) * (points.length - 1))
    return Math.max(0, Math.min(points.length - 1, i))
  }
  const move = (clientX: number) => {
    const i = at(clientX)
    setActive(i)
    onScrub?.(i)
  }
  const end = () => {
    setActive(null)
    onScrub?.(null)
  }

  return (
    <div className={className}>
      <div
        ref={box}
        className="relative cursor-crosshair select-none"
        style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => move(e.clientX)}
        onPointerMove={(e) => (e.buttons > 0 || e.pointerType === "mouse") && move(e.clientX)}
        onPointerUp={end}
        onPointerLeave={end}
        onPointerCancel={end}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H }} className="block w-full overflow-visible text-foreground" role="img" aria-label={ariaLabel}>
          {[1, 2, 3, 4].map((n) => (
            <line key={n} x1={0} x2={W} y1={(H / 5) * n} y2={(H / 5) * n} stroke="currentColor" strokeOpacity={0.08} vectorEffect="non-scaling-stroke" />
          ))}
          {lines ? (
            lines.map((l, k) => (
              <polyline key={k} points={str(l.values.map((v, i) => [geo.x(i), geo.y(v)] as const))} fill="none" strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" className={l.className} stroke="currentColor" />
            ))
          ) : (
            <>
              <polygon points={`${geo.x(0)},${H} ${str(coords)} ${geo.x(points.length - 1)},${H}`} fill="currentColor" opacity={0.08} />
              {est ? <polyline points={est} fill="none" stroke="currentColor" strokeWidth={3} strokeDasharray="7 6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /> : null}
              <polyline points={real} fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
          {reference ? <polyline points={refPts} fill="none" stroke="currentColor" strokeOpacity={0.55} strokeWidth={2.5} strokeDasharray="6 6" vectorEffect="non-scaling-stroke" /> : null}
        </svg>
        {active !== null ? (
          <>
            <span aria-hidden="true" className="pointer-events-none absolute top-0 h-full w-0.5 bg-foreground" style={{ left: `${(dx / W) * 100}%` }} />
            <span aria-hidden="true" className="pointer-events-none absolute -top-2 -translate-x-1/2 rounded-lg bg-foreground px-ds-sm py-0.5 font-body text-[11px] text-card" style={{ left: `${(dx / W) * 100}%` }}>
              {shortDay(points[active].day)}
            </span>
          </>
        ) : null}
        <span aria-hidden="true" className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-line bg-primary" style={{ left: `${(dx / W) * 100}%`, top: `${(dy / H) * 100}%` }} />
      </div>
      <div className="mt-ds-xs flex justify-between">
        <span className="font-body text-[11px] text-muted-foreground">{shortDay(points[0].day)}</span>
        <span className="font-body text-[11px] text-muted-foreground">{shortDay(points[points.length - 1].day)}</span>
      </div>
    </div>
  )
}
