interface Props<T extends string> {
  options: Array<{ id: T; label: string }>
  value: T
  onChange: (v: T) => void
}

/** A quiet segmented control. */
export function LensTiles<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <div role="group" aria-label="Breakdown lens" className="grid gap-ds-xs" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className="min-h-[44px] font-label text-label text-muted-foreground transition-[background-color,color,scale] duration-200 motion-reduce:transition-none aria-pressed:bg-muted aria-pressed:text-foreground"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
