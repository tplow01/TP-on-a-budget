const HOUSE = "M1.5 6.5 7 1.5l5.5 5v6h-11Z"
const HOTEL = "M1.5 7 5 2h16l3.5 5v7.5h-23Z"

const said = (n: number) => (n >= 5 ? "Hotel" : n > 0 ? `${n} ${n === 1 ? "house" : "houses"}` : "No houses yet")

/** Four house slots, then a hotel in their place. `count` is 0 to 5. */
export function Houses({ count, large }: { count: number; large?: boolean }) {
  const empty = "fill-none stroke-muted-foreground opacity-60"
  const house = large ? "size-[34px]" : "size-[13px]"
  const hotel = large ? "h-[34px] w-[54px]" : "h-[15px] w-6"
  const width = large ? 0.7 : 1.2
  const dash = large ? "1.4 1" : "2 1.6"
  return (
    <span className={`flex shrink-0 ${large ? "items-end justify-center gap-1.5" : "items-center gap-0.5"}`}>
      {count < 5
        ? [0, 1, 2, 3].map((i) => (
            <svg key={i} aria-hidden="true" viewBox="0 0 14 14" className={house}>
              <path d={HOUSE} className={i < count ? "fill-success stroke-line" : empty} strokeWidth={width} strokeDasharray={i < count ? undefined : dash} strokeLinejoin="round" />
            </svg>
          ))
        : null}
      {/* The large row also shows the hotel still to be earned. */}
      {count >= 5 || large ? (
        <svg aria-hidden="true" viewBox="0 0 26 16" className={hotel}>
          <path d={HOTEL} className={count >= 5 ? "fill-primary stroke-line" : empty} strokeWidth={0.9} strokeDasharray={count >= 5 ? undefined : "1.6 1.2"} strokeLinejoin="round" />
          {count >= 5 ? <path d="M6 10h2M12 10h2M18 10h2" stroke="#fff" strokeWidth="2" /> : null}
        </svg>
      ) : null}
      <span className="sr-only">{said(count)}</span>
    </span>
  )
}
