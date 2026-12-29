interface Props<T extends string> {
  options: Array<{ id: T; label: string }>
  value: T
  onChange: (v: T) => void
}

/** A quiet segmented tablist. */
export function LensTiles<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <div role="tablist" aria-label="Breakdown lens" className="grid gap-ds-xs" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className="min-h-[44px] rounded-lg font-label text-[13px] text-muted-foreground transition-[background-color,color,scale] duration-200 motion-reduce:transition-none aria-selected:bg-muted aria-selected:text-foreground"
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
