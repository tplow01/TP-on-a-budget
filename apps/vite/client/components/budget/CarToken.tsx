/** The game token that lands on the active space: a die-cast vintage racer in silver, facing right. */
export function CarToken({ className }: { className?: string }) {
  const edge = "#4b5257"
  return (
    <svg viewBox="0 0 200 92" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pewter" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4f6f7" />
          <stop offset="0.45" stopColor="#b9c0c5" />
          <stop offset="0.75" stopColor="#8b9399" />
          <stop offset="1" stopColor="#aab1b6" />
        </linearGradient>
      </defs>

      <g stroke={edge} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        {/* body: raised tail, scooped cockpit, long bonnet, rounded nose */}
        <path fill="url(#pewter)" d="M8 66 C10 40 24 16 50 9 C60 6 70 7 72 12 L73 30 C75 42 86 45 96 40 L112 27 C116 24 120 24 126 25 L170 32 C184 35 191 47 191 58 C191 64 188 68 182 68 L20 70 C12 70 8 69 8 66 Z" />
        {/* cockpit, seat and steering wheel */}
        <path fill="#2b3034" d="M76 31 C79 41 87 42 95 37 L104 29 C97 24 84 24 76 31 Z" />
        <path fill="none" strokeWidth="4" d="M97 36 L108 17" />
        {/* side rail and engine block */}
        <path fill="#2b3034" stroke="none" d="M50 52 L122 48 L120 56 L50 58 Z" />
        <path fill="url(#pewter)" d="M106 56 H146 V72 H106 Z" />
        <path fill="url(#pewter)" d="M60 66 H146 L142 76 H64 Z" />
      </g>

      {/* bonnet louvres */}
      <g stroke={edge} strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M122 32 V48 M131 33 V48 M140 34 V49 M149 35 V49 M158 37 V49 M167 39 V49" />
        <path d="M112 61 H140 M112 66 H140" strokeWidth="2" />
        <path d="M120 27 L172 37" strokeWidth="2" />
      </g>
      <path d="M22 50 C26 32 36 19 54 14" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />

      {/* wheels: tyre, rim, hub and spoke holes */}
      {[40, 162].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="67" r="23" fill="#8f969b" stroke={edge} strokeWidth="2.5" />
          <circle cx={cx} cy="67" r="16" fill="url(#pewter)" stroke={edge} strokeWidth="2" />
          <circle cx={cx} cy="67" r="11" fill="none" stroke={edge} strokeWidth="3" strokeDasharray="3 5.6" />
          <circle cx={cx} cy="67" r="5" fill="#2b3034" />
        </g>
      ))}
    </svg>
  )
}
