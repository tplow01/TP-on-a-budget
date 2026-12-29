import { useEffect, useLayoutEffect, useRef, useState } from "react"

type Pair = [number, number]

const PIPS: Record<number, [number, number][]> = {
  1: [[28, 28]],
  2: [[15, 15], [41, 41]],
  3: [[15, 15], [28, 28], [41, 41]],
  4: [[15, 15], [41, 15], [15, 41], [41, 41]],
  5: [[15, 15], [41, 15], [28, 28], [15, 41], [41, 41]],
  6: [[15, 15], [41, 15], [15, 28], [41, 28], [15, 41], [41, 41]],
}
/** The front and right faces that go with each top, as on a real die (opposite faces add up to 7). */
const SIDES: Record<number, Pair> = { 1: [2, 3], 2: [3, 1], 3: [1, 2], 4: [1, 5], 5: [3, 6], 6: [2, 4] }

const SIZE = 50
const HALF = SIZE / 2
const FACES = [
  { turn: "", normal: [0, 0, 1] },
  { turn: "rotateX(180deg)", normal: [0, 0, -1] },
  { turn: "rotateX(-90deg)", normal: [0, 1, 0] },
  { turn: "rotateX(90deg)", normal: [0, -1, 0] },
  { turn: "rotateY(90deg)", normal: [1, 0, 0] },
  { turn: "rotateY(-90deg)", normal: [-1, 0, 0] },
]
const facesOf = (n: number) => {
  const [front, right] = SIDES[n] ?? SIDES[1]
  return [n, 7 - n, front, 7 - front, right, 7 - right]
}

interface Pose { x: number; y: number; lift: number; yaw: number; roll: number; spin: number; shade: number }

const SCOOP = 200
/** Hops: share of the time, height, distance covered, degrees rolled. Each loses energy to the last. */
const HOPS = [
  { time: 0.4, high: 84, far: 105, roll: 300 },
  { time: 0.24, high: 30, far: 80, roll: 160 },
  { time: 0.14, high: 9, far: 35, roll: 80 },
]
const FAR = HOPS.reduce((s, h) => s + h.far, SIZE)
/** Dice never land square to the table. The same number always rests at the same angle. */
const restYaw = (n: number, i: number) => (i ? 1 : -1) * (5 + ((n * 5) % 9))
const resting = (n: number, i: number): Pose => ({ x: 0, y: 0, lift: 0, yaw: restYaw(n, i), roll: 0, spin: 0, shade: 0 })

/** Where a thrown die is, `t` from 0 to 1. */
function thrown(t: number, n: number, i: number): Pose {
  if (t >= 1) return resting(n, i)
  let x = -FAR
  let roll = -HOPS.reduce((s, h) => s + h.roll, 90)
  let lift = 0
  let start = 0
  let tipping = true
  for (const h of HOPS) {
    if (t < start + h.time) {
      const u = (t - start) / h.time
      x += h.far * u
      roll += h.roll * u
      lift = h.high * 4 * u * (1 - u)
      tipping = false
      break
    }
    start += h.time
    x += h.far
    roll += h.roll
  }
  if (tipping) {
    // The last tip: slows as it climbs over its edge, then drops flat.
    const u = (t - start) / (1 - start)
    const p = 0.5 + 4 * (u - 0.5) ** 3
    roll = -90 + 90 * p
    x = -HALF + Math.SQRT1_2 * SIZE * Math.sin(((p * 90 - 45) * Math.PI) / 180)
  }
  const left = Math.max(0, 1 - t / (HOPS[0].time + HOPS[1].time))
  return { x, y: (i ? -26 : 34) * left, lift, yaw: restYaw(n, i) + (i ? 38 : -46) * left, roll, spin: (i ? 200 : -230) * left, shade: Math.min(1, (1 - t) * 5) }
}

function paint(die: HTMLElement, ground: HTMLElement, p: Pose) {
  const [r, s, w] = [p.roll, p.spin, p.yaw].map((d) => (d * Math.PI) / 180)
  // How far the lowest corner is below the middle, so the die rests on the table at any angle.
  const under = HALF * (Math.abs(Math.sin(r)) + Math.abs(Math.cos(r)) * (Math.abs(Math.sin(s)) + Math.abs(Math.cos(s))))
  die.style.transform = `translate3d(${p.x}px,${p.y}px,${under + p.lift}px) rotateZ(${p.yaw}deg) rotateY(${p.roll}deg) rotateX(${p.spin}deg)`
  ground.style.transform = `translate3d(${p.x}px,${p.y}px,0) scale(${1 + p.lift / 160})`
  ground.style.opacity = String((p.shade * 0.3) / (1 + p.lift / 30))
  // Faces catch the light as they turn.
  ;[...die.children].forEach((el, i) => {
    const [a, b, c] = FACES[i].normal
    const y1 = b * Math.cos(s) - c * Math.sin(s)
    const z1 = b * Math.sin(s) + c * Math.cos(s)
    const x2 = a * Math.cos(r) + z1 * Math.sin(r)
    const z2 = -a * Math.sin(r) + z1 * Math.cos(r)
    const x3 = x2 * Math.cos(w) - y1 * Math.sin(w)
    const y3 = x2 * Math.sin(w) + y1 * Math.cos(w)
    const face = el.firstElementChild as SVGElement
    // Seen almost edge-on, a face is only a jagged line.
    face.style.opacity = y3 * 0.53 + z2 * 0.85 < 0.12 ? "0" : "1"
    face.style.filter = `brightness(${0.8 + 0.2 * Math.max(0, z2 * 0.95 - x3 * 0.25 + y3 * 0.2)})`
  })
}

/** Two dice on a table seen from above. While `rolling` they are scooped up, thrown and land on `dice`. */
export function Dice({ dice, rolling, onLanded }: { dice: Pair; rolling: boolean; onLanded: () => void }) {
  const [shown, setShown] = useState(dice)
  const dies = useRef<(HTMLDivElement | null)[]>([])
  const grounds = useRef<(HTMLDivElement | null)[]>([])
  const landed = useRef(onLanded)
  landed.current = onLanded
  const [a, b] = dice

  const put = (i: number, p: Pose) => {
    const die = dies.current[i]
    const ground = grounds.current[i]
    if (die && ground) paint(die, ground, p)
  }

  useLayoutEffect(() => {
    if (rolling) return
    setShown([a, b])
    ;[a, b].forEach((n, i) => put(i, resting(n, i)))
  }, [rolling, a, b])

  useEffect(() => {
    if (!rolling) return
    const to = [a, b]
    const from = shown
    const length = [1500, 1400].map((ms) => ms + Math.random() * 120)
    let frame = 0
    let wait = 0
    let swapped = false
    const began = performance.now()
    const tick = (time: number) => {
      const t = time - began
      if (t < SCOOP) {
        const u = Math.max(0, t / SCOOP) ** 2
        from.forEach((n, i) => put(i, { ...resting(n, i), x: -FAR * u, lift: 40 * u, roll: -90 * u }))
      } else {
        // New numbers go on while the dice are out of sight.
        if (!swapped) setShown([a, b])
        swapped = true
        // The right die leads, so they never pass through each other.
        const at = to.map((_, i) => Math.max(0, t - SCOOP - (i ? 0 : 90)) / length[i])
        to.forEach((n, i) => put(i, thrown(at[i], n, i)))
        if (at.every((x) => x >= 1)) {
          // A beat to read the numbers before the card turns.
          wait = window.setTimeout(() => landed.current(), 300)
          return
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(wait)
    }
    // `shown` is only where the throw starts from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rolling, a, b])

  return (
    <div aria-hidden="true" className="pointer-events-none relative z-10 h-[104px] pt-6 [perspective:900px]">
      <div className="flex h-full items-center justify-center gap-8 [transform-style:preserve-3d] [transform:rotateX(32deg)]">
        {shown.map((n, i) => (
          <div key={i} className="relative [transform-style:preserve-3d]" style={{ width: SIZE, height: SIZE }}>
            <div ref={(el) => void (grounds.current[i] = el)} className="absolute inset-0 rounded-full bg-foreground opacity-0 blur-[6px]" />
            <div ref={(el) => void (dies.current[i] = el)} className="absolute inset-0 [transform-style:preserve-3d]">
              {facesOf(n).map((v, f) => (
                <div key={f} className="absolute inset-0 [transform-style:preserve-3d]" style={{ transform: FACES[f].turn }}>
                  <svg viewBox="0 0 56 56" className="absolute inset-0 size-full [backface-visibility:hidden]" style={{ transform: `translateZ(${HALF}px)` }}>
                    <rect x="0.75" y="0.75" width="54.5" height="54.5" rx="6" className="fill-popover stroke-line" strokeWidth="1.5" />
                    {PIPS[v].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="5" className="fill-foreground" />)}
                  </svg>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
