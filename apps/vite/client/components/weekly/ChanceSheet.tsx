import { useRef, useState } from "react"
import { chanceNow, rollChance, setChance, type ChanceCard } from "../../lib/chance"
import type { WeeklyBudget } from "../../lib/weekly"
import { Sheet } from "../shared/Sheet"
import { Dice } from "./Dice"
import { primary } from "./ui"

interface Props {
  budget: WeeklyBudget
  cards: ChanceCard[]
  /** False until the cloud copy has been read. */
  safeToSave: boolean
  onChange: (fn: (w: WeeklyBudget | undefined) => WeeklyBudget | undefined) => void
  onClose: () => void
}

const side = "flex flex-col border border-line p-2.5 [backface-visibility:hidden] [grid-area:1/1]"
const inner = "flex flex-1 flex-col items-center justify-center gap-ds-sm border border-line p-ds-md text-center"

/** One card a week, drawn with a roll of two dice. */
export function ChanceSheet({ budget, cards, safeToSave, onChange, onClose }: Props) {
  const [rolling, setRolling] = useState(false)
  const [rolled, setRolled] = useState(false)
  const busy = useRef(false)
  const drawn = chanceNow(budget, new Date())
  const shown = drawn && !rolling ? drawn : null

  const roll = () => {
    if (busy.current || !safeToSave || drawn) return
    // Outside the updater: a budget edit can be replayed, and must not draw again.
    const draw = rollChance(cards)
    if (!draw) return
    busy.current = true
    setRolled(true)
    onChange((w) => w && setChance(w, new Date(), draw))
    setRolling(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  }

  return (
    <Sheet title="Chance" plate="bg-accent text-foreground" bare back="Close" onBack={onClose}>
      {!drawn && cards.length === 0 ? (
        <p className="text-balance py-ds-lg text-center font-body text-row text-muted-foreground">No card this week. Chance needs a bit more spending history.</p>
      ) : (
        <>
          <div className="[perspective:1000px]">
            <div className={`grid min-h-[340px] [transform-style:preserve-3d] motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out ${shown ? "[transform:rotateY(180deg)]" : ""}`}>
              <div aria-hidden={shown ? true : undefined} className={`${side} bg-accent text-foreground`}>
                <div className={inner}>
                  <p aria-hidden="true" className="font-display text-[170px] font-black leading-none">?</p>
                  <p className="card-title">This week's card</p>
                </div>
              </div>
              <div aria-hidden={shown ? undefined : true} className={`${side} bg-popover [transform:rotateY(180deg)]`}>
                {shown ? (
                  <div className={inner}>
                    <h3 className="card-title">Chance</h3>
                    <p className="max-w-full break-words font-display text-figure font-black leading-none tabular-nums">{shown.card.big}</p>
                    <p className="text-balance font-body text-title leading-snug">{shown.card.line}</p>
                    <p className="text-balance font-body text-row tabular-nums">{shown.card.why}</p>
                    <p className="font-body text-caption tabular-nums text-muted-foreground">{shown.card.sub}</p>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          <Dice dice={drawn?.dice ?? [1, 2]} rolling={rolling} onLanded={() => setRolling(false)} />
          {shown ? (
            <p className="text-center font-body text-row text-muted-foreground">Next card on Sunday</p>
          ) : (
            <>
              <button type="button" disabled={rolling || !safeToSave} onClick={roll} className={`${primary} min-h-[56px]`}>Roll for your card</button>
              <p className="text-balance text-center font-body text-row text-muted-foreground">One card each Sunday, always something true from your own spending.</p>
            </>
          )}
        </>
      )}
      <p role="status" className="sr-only">{rolled && shown ? `${shown.card.big}. ${shown.card.line} ${shown.card.why} ${shown.card.sub}` : ""}</p>
    </Sheet>
  )
}
