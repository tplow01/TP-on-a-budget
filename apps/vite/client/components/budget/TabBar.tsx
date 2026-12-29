import { useLayoutEffect, useRef, type ComponentType } from "react"
import { CarToken } from "./CarToken"
import { BudgetIcon, IncomeIcon, SpendIcon, TotalIcon } from "./icons"

export type TabId = "total" | "spend" | "income" | "budget"

const TABS: Array<{ id: TabId; label: string; band: string; Icon: ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: "total", label: "Total", band: "bg-primary", Icon: TotalIcon },
  { id: "spend", label: "Spend", band: "bg-accent", Icon: SpendIcon },
  { id: "income", label: "Income", band: "bg-success", Icon: IncomeIcon },
  { id: "budget", label: "Budget", band: "bg-pink", Icon: BudgetIcon },
]

export function TabBar({ tab, onChange }: { tab: TabId; onChange: (t: TabId) => void }) {
  const index = TABS.findIndex((t) => t.id === tab)
  const car = useRef<HTMLSpanElement>(null)
  const from = useRef(index)

  // The car only ever drives forwards. To reach a space behind it, it leaves off the right and comes back in from the left.
  useLayoutEffect(() => {
    const prev = from.current
    from.current = index
    const el = car.current
    if (prev === index || !el?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    const at = (space: number, offset: number) => ({ transform: `translateX(${space * 100}%)`, offset })
    const off = { left: -1, right: TABS.length }
    const wraps = index < prev
    const exit = wraps ? off.right - prev : 0
    const distance = wraps ? exit + (index - off.left) : index - prev
    const frames = wraps
      ? [at(prev, 0), at(off.right, exit / distance), at(off.left, exit / distance), at(index, 1)]
      : [at(prev, 0), at(index, 1)]

    el.getAnimations().forEach((a) => a.cancel())
    el.animate(frames, { duration: 350 + distance * 150, easing: "cubic-bezier(0.45, 0, 0.2, 1)" })
  }, [index])

  return (
    // Four spaces off the board: a colour band, a name and a picture. Your token lands on the one you pick.
    <nav
      aria-label="Budget sections"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto grid w-full max-w-[480px] grid-cols-4 divide-x overflow-hidden divide-line border-t border-line bg-card sm:border-x"
    >
      {TABS.map(({ id, label, band, Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={tab === id ? "page" : undefined}
          onClick={() => onChange(id)}
          className="relative flex min-w-[44px] flex-col items-center pb-[calc(env(safe-area-inset-bottom)+8px)] [@media(max-height:700px)]:pb-[calc(env(safe-area-inset-bottom)+6px)] text-muted-foreground aria-[current=page]:bg-popover aria-[current=page]:text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-foreground"
        >
          <span aria-hidden="true" className={`deed-band w-full [@media(max-height:700px)]:h-3 ${band}`} />
          {/* landing spot for the token */}
          <span aria-hidden="true" className="h-10 [@media(max-height:700px)]:h-8" />
          <Icon className="size-7 [@media(max-height:700px)]:size-6" strokeWidth={1.2} />
          <span className="mt-1 font-label text-fine font-extrabold uppercase leading-none tracking-[0.08em]">{label}</span>
        </button>
      ))}
      <span
        ref={car}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-[20px] [@media(max-height:700px)]:top-[13px] flex w-1/4 justify-center"
        style={{ transform: `translateX(${index * 100}%)` }}
      >
        <CarToken className="h-[37px] w-20 [@media(max-height:700px)]:h-[29px] [@media(max-height:700px)]:w-16" />
      </span>
    </nav>
  )
}
