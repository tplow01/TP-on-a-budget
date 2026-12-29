import { UserRound } from "lucide-react"

interface HeaderProps {
  /** First letter of the signed-in email, or null when signed out. */
  profileInitial: string | null
  onOpenProfile: () => void
}

/** The same top bar on every tab: the name plate and your profile. The board tabs below say where you are. */
export function BoardHeader({ profileInitial, onOpenProfile }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-ds-sm border-b border-line-soft bg-background px-ds-md pb-ds-sm pt-[calc(env(safe-area-inset-top)+12px)] [@media(max-height:700px)]:pb-ds-xs [@media(max-height:700px)]:pt-[calc(env(safe-area-inset-top)+4px)]">
      <h1 className="name-plate">TP on a Budget</h1>
      <button
        type="button"
        onClick={onOpenProfile}
        aria-label="Profile and settings"
        className="flex size-12 shrink-0 items-center justify-center border border-line bg-card font-heading text-title font-extrabold uppercase text-foreground"
      >
        {profileInitial ?? <UserRound className="size-6" strokeWidth={2.5} />}
      </button>
    </header>
  )
}
