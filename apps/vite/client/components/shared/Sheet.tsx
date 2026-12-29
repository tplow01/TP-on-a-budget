import { motion } from "framer-motion"
import { Check, ChevronLeft, X } from "lucide-react"
import { useEffect, useRef, type ReactNode } from "react"

interface Props {
  title: string
  /** Small line above the title. */
  eyebrow?: string
  /** Colour classes of the title plate, e.g. a category's `${band} ${ink}`. */
  plate?: string
  /** What the bottom button says. "Close" and "Done" leave; anything else goes back a step. */
  back: string
  onBack: () => void
  /** The content is its own cards, so do not put it inside one. */
  bare?: boolean
  /** A bottom sheet only as tall as its content, over a dimmed page, for a couple of controls. */
  short?: boolean
  children: ReactNode
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]'

/** The one sheet, full-screen unless `short`. Only the content scrolls; the way back has its own bar. Wrap in AnimatePresence so it slides out. */
export function Sheet({ title, eyebrow, plate = "bg-primary text-white", back, onBack, bare, short, children }: Props) {
  const sheet = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const leave = useRef(onBack)
  leave.current = onBack

  // Give focus back to whatever opened the sheet.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    return () => opener?.focus?.()
  }, [])
  useEffect(() => {
    sheet.current?.focus()
    scroller.current?.scrollTo(0, 0)
  }, [title])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return leave.current()
      if (e.key !== "Tab" || !sheet.current) return
      const items = [...sheet.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      const first = items[0]
      const last = items[items.length - 1]
      const at = document.activeElement
      const outside = !sheet.current.contains(at) || at === sheet.current
      if (e.shiftKey ? outside || at === first : at === last || !sheet.current.contains(at)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first)?.focus()
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  const header = (
    <header className={`border border-line px-ds-sm py-ds-md text-center ${plate}`}>
      {eyebrow ? <p className="font-label text-fine font-bold uppercase tracking-[0.2em]">{eyebrow}</p> : null}
      <h2 className="break-words font-label text-title font-extrabold uppercase tracking-[0.06em]">{title}</h2>
    </header>
  )
  const Icon = back === "Done" ? Check : back === "Close" ? X : ChevronLeft
  const content = (
    <>
      <div ref={scroller} className={`overflow-y-auto overscroll-contain ${short ? "min-h-0" : "flex-1"}`}>
        <div className={`mx-auto flex w-full max-w-[480px] flex-col px-ds-md pb-ds-md ${short ? "pt-ds-md" : "min-h-full pt-[calc(env(safe-area-inset-top)+12px)]"}`}>
          {bare ? (
            <div className="space-y-ds-md">{header}{children}</div>
          ) : (
            <div className="flex-1 border border-line bg-popover p-ds-sm">
              {header}
              <div className="px-ds-sm pb-ds-sm pt-ds-md">{children}</div>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-line bg-popover px-ds-md pb-[calc(env(safe-area-inset-bottom)+12px)] pt-ds-sm">
        <div className="mx-auto w-full max-w-[448px]">
          <button type="button" onClick={onBack} className="ds-button w-full border border-line bg-card">
            <Icon aria-hidden="true" className="size-4" strokeWidth={3} /> {back}
          </button>
        </div>
      </div>
    </>
  )
  const dialog = {
    ref: sheet,
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-label": title,
  }
  const slide = { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const }

  if (short) {
    // The root carries the variant names, so AnimatePresence waits for the backdrop and panel to leave.
    return (
      <motion.div {...dialog} className="fixed inset-0 z-[45] flex flex-col justify-end outline-none focus-visible:outline-none" initial="hidden" animate="shown" exit="hidden">
        <motion.div aria-hidden="true" onClick={onBack} className="absolute inset-0 bg-black/50" variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }} transition={slide} />
        <motion.div
          className="relative mx-auto flex max-h-[85dvh] w-full max-w-[480px] flex-col border-t border-line bg-background sm:border-x"
          variants={{ hidden: { y: "100%" }, shown: { y: 0 } }}
          transition={slide}
        >
          {content}
        </motion.div>
      </motion.div>
    )
  }
  return (
    <motion.div
      {...dialog}
      className="fixed inset-0 z-[45] flex flex-col bg-background outline-none focus-visible:outline-none"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={slide}
    >
      {content}
    </motion.div>
  )
}
