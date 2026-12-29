import { labelById } from "../../lib/labels"
import type { RelabelFailure, RelabelRequest } from "../../lib/relabel"

interface Props {
  failure: RelabelFailure | undefined
  onRetry: (req: RelabelRequest) => void
  onDismiss: (seq: number) => void
}

/** Shown above the tab bar, on any tab, when a label change did not save. One failure at a time. */
export function SaveAlert({ failure, onRetry, onDismiss }: Props) {
  if (!failure) return null
  const { seq, merchant, partial, id, label, applyToMerchant } = failure
  // The buttons remove the alert they sit in, so hand focus to the current tab rather than losing it.
  const keepFocus = () => document.querySelector<HTMLElement>('nav[aria-label="Budget sections"] [aria-selected="true"]')?.focus()
  return (
    <div role="alert" className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+88px)] z-[48] mx-auto w-full max-w-[480px] px-ds-md">
      <div className="space-y-ds-xs rounded-lg border border-line bg-card p-ds-sm text-foreground">
        <p className="font-body text-[14px] font-bold text-primary">
          {partial
            ? `Only part of “${labelById(label).name}” for ${merchant} saved.`
            : `Couldn't save “${labelById(label).name}” for ${merchant}. The change was undone.`}
        </p>
        <div className="flex gap-ds-sm">
          <button type="button" onClick={() => { keepFocus(); onRetry({ id, label, applyToMerchant }) }} className="min-h-[44px] font-label text-[12px] underline">
            Retry
          </button>
          <button type="button" onClick={() => { keepFocus(); onDismiss(seq) }} className="min-h-[44px] font-label text-[12px] underline">
            Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}
