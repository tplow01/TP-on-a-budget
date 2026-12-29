import type { ReactNode } from "react"

/** Placeholder cards shaped like the real content, with one spoken status for screen readers. */

const Bone = ({ className }: { className: string }) => <div className={`animate-pulse rounded-sm bg-muted motion-reduce:animate-none ${className}`} />

function Card({ band, children }: { band: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-card">
      <div className={`deed-band ${band}`} />
      <div className="px-5 pt-5">
        <Bone className="h-4 w-28" />
      </div>
      {children}
    </div>
  )
}

function Status({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-ds-md">{children}</div>
    </div>
  )
}

const Stats = () => (
  <div className="mx-5 grid grid-cols-3 gap-ds-sm border-t border-line-soft py-ds-md">
    {[0, 1, 2].map((i) => (
      <div key={i} className="space-y-ds-xs">
        <Bone className="h-3 w-10" />
        <Bone className="h-5 w-16" />
      </div>
    ))}
  </div>
)

const Rows = ({ count = 3 }: { count?: number }) => (
  <div className="divide-y divide-line-soft">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="flex min-h-[56px] items-center justify-between gap-ds-sm px-5 py-ds-sm">
        <div className="space-y-ds-xs">
          <Bone className="h-4 w-36" />
          <Bone className="h-3 w-24" />
        </div>
        <Bone className="h-4 w-16" />
      </div>
    ))}
  </div>
)

const HeadlineCard = ({ band, chart }: { band: string; chart?: string }) => (
  <Card band={band}>
    <div className="space-y-ds-sm p-5">
      <Bone className="h-12 w-48" />
      <Bone className="h-4 w-40" />
      {chart ? <Bone className={`w-full ${chart}`} /> : <Bone className="h-3 w-52" />}
    </div>
    {chart ? <Stats /> : null}
  </Card>
)

const FlowCard = () => (
  <Card band="bg-accent">
    <div className="space-y-ds-md p-5">
      <div className="grid grid-cols-3 gap-ds-sm">
        <Bone className="h-10" />
        <Bone className="h-10" />
        <Bone className="h-10" />
      </div>
      <Bone className="h-12 w-48" />
    </div>
  </Card>
)

const ListCard = ({ band }: { band: string }) => (
  <Card band={band}>
    <Rows />
  </Card>
)

export const TotalSkeleton = () => (
  <Status label="Loading your total…">
    <HeadlineCard band="bg-primary" chart="h-[210px]" />
    <FlowCard />
    <ListCard band="bg-secondary" />
  </Status>
)

export const FlowSkeleton = () => (
  <Status label="Loading transactions…">
    <FlowCard />
  </Status>
)

export const SpendSkeleton = () => (
  <Status label="Loading transactions…">
    <HeadlineCard band="bg-secondary" chart="h-[130px]" />
    <ListCard band="bg-accent" />
  </Status>
)

export const IncomeSkeleton = () => (
  <Status label="Loading transactions…">
    <HeadlineCard band="bg-success" />
    <ListCard band="bg-[hsl(199_60%_45%)]" />
  </Status>
)
