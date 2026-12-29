# Weekly Budget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a fourth "Budget" tab: a weekly goal, category limits with averages, leave-out / pay-from-savings, and a savings pot.

**Architecture:** All maths is pure functions in `client/lib/weekly.ts`. Settings, marks and locked weeks live in `BudgetState.weekly` (saved to `public.budgets` JSON, no migration). The screen is new components in `client/components/weekly/`, matching the approved mockup `client/zz-budget-preview.tsx`.

**Tech Stack:** Vite, React, TypeScript, Tailwind v4, vitest. Run from `apps/vite` with `./node_modules/.bin/{tsc,vitest,vite}`.

**Spec:** `docs/superpowers/specs/2026-12-29-weekly-budget-design.md`

## Global Constraints

- No server changes, no database migration, no new packages.
- Week is Sunday to Saturday by `purchaseDate`, in local time.
- Bill labels: `rent, utilities, phone_internet, insurance, loans, fees, government`, plus merchants `detectRecurring` marks monthly.
- Square corners, deed bands, soft `border-line`, no drop shadows. Tab band `#c42a7c`.
- Copy is taken verbatim from the spec's "The screen" section.
- Do not commit or push (pushing `master` deploys); leave changes for the user to ask.

## Review Focus

- A failed transaction read returns `[]`: must not lock weeks or credit savings (Task 1 test).
- Writing a locked week before the cloud budget has loaded would overwrite the cloud copy: lock only when `status` is `synced`, `saving` or `local` (Task 2).
- A pending purchase that posts under a new id keeps its mark (Task 1 test).
- A week before the synced history starts is skipped, not counted as $0 spent (Task 1 test).
- Last-sync time is `min(bank_accounts.updated_at)`; no accounts means nothing locks (Task 1 test).

---

### Task 1: Week calculation

**Files:** Create `client/lib/weekly.ts`, `client/lib/weekly.test.ts`. Modify `client/lib/budget.ts` (add `weekly?: WeeklyBudget` to `BudgetState`).

**Produces:**
```ts
type MarkKind = "out" | "saved"
interface Mark { id: string; merchant: string; amount: number; date: string; kind: MarkKind }
interface LockedWeek { week: string; goal: number; owedIn: number; spent: number; drawn: number }
interface WeeklyBudget { start: string; goals: { from: string; amount: number }[]; limits: Partial<Record<GroupId, number>>; marks: Mark[]; locked: LockedWeek[] }
interface Purchase { t: Txn; group: GroupId; mark: MarkKind | null; counted: number; drawn: number }
interface Week extends LockedWeek { available: number; result: number; added: number; pot: number; locked: boolean; rows: Purchase[] }
weekStartOf(d: Date): string            // Sunday, YYYY-MM-DD
addWeeks(week: string, n: number): string
startBudget(goal: number, limits: WeeklyBudget["limits"], now: Date): WeeklyBudget
setGoal(b: WeeklyBudget, amount: number, now: Date): WeeklyBudget   // replaces/appends the entry for this week
setMark(b: WeeklyBudget, t: Txn, kind: MarkKind | null): WeeklyBudget
computeBudget(b, txs: Txn[], overrides, now: Date): { weeks: Week[]; current: Week; saved: number; groupSpent: Record<GroupId, number> }  // weeks oldest first; saved = current pot before this week's result
lockWeeks(b, txs, overrides, syncedAt: string | null, now: Date): WeeklyBudget   // returns b itself when nothing changes
weeklyHistory(b: WeeklyBudget | null, txs, overrides, now): { week: string; total: number; byGroup: Record<GroupId, number> }[]  // up to 8 full past weeks, oldest first
average(values: number[]): number | null   // null under 2 weeks
suggestGoal(history): number | null        // average total rounded to $10
```

Rules: walk weeks from `b.start`; locked weeks use stored numbers (rows empty). `available = goal - owedIn`; `result = available - spent`; next `owedIn = max(0, -result)`; `added = max(0, result)`. `saved` marks draw `min(pot, amount)` in purchase-date order from the pot as it stood before that week; the rest is counted. `pot` is after the week (`pot - drawn + added`; the current week's `added` is not yet in `saved`). A week is in the list only if history reaches its start (`earliest purchase date <= week`), except the current week. Marks match by id, else merchant key + amount + purchase date, one transaction per mark. `lockWeeks` locks, in order, weeks older than last week that ended before the sync date and are covered by history; stops at the first that is not.

- [ ] **Step 1:** Write `weekly.test.ts` with these cases (now = 2026-12-29, goal 250):
  - spec table: weeks spending 210, 290, 195 → available 250/250/210, saved 40, 40, 55
  - `"rent and a monthly repeat are excluded, a weekly repeat counts"`
  - `"leave out keeps the pot; pay from savings draws it"`; `"pot too small: pays what it can, rest counts"` (pot 40, purchase 100 → drawn 40, spent 60)
  - `"a mark survives a new transaction id"`
  - `"negative available shows as owed and carries"`
  - `"goal change leaves last week's goal alone"`
  - `"no lock with empty txs or null syncedAt"`; `"locks only weeks older than last week and synced past"`; `"a locked week does not recalculate"`
  - `"weeks before synced history are skipped"`; `"under 2 weeks gives no average"`; `"suggestion rounds to $10"`
- [ ] **Step 2:** `./node_modules/.bin/vitest run client/lib/weekly.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement. Use `labelOf`, `purchaseDate`, `SPEND_GROUPS`, `detectRecurring`, and `merchantKey` from `./insights` (the one `detectRecurring` keys on).
- [ ] **Step 4:** Same command → PASS.

### Task 2: Tab, state and main screen

**Files:** Create `client/components/weekly/{BudgetTab,Setup,Sheet}.tsx`. Modify `client/hooks/useBudget.ts`, `client/components/budget/{TabBar,icons}.tsx`, `client/pages/Index.tsx`.

**Produces:** `actions.setWeekly(next: WeeklyBudget | undefined)`; `BudgetTab({ data, state, actions, status, onOpenProfile })`; `Sheet({ title, back, onBack, children })` (z-[45], Escape = back, focus on open).

- [ ] `TabId` gains `"budget"`; grid-cols-4, car wrapper `w-1/4`; `BudgetIcon` is the mockup's jar.
- [ ] `BudgetTab`: skeleton while `txs === null` or not loaded; "Link a bank" card (as `TotalTab`) with no transactions; `Setup` when `state.weekly` is unset; otherwise the three cards from the mockup, driven by `computeBudget`.
- [ ] Lock effect: call `lockWeeks` and save only when `status` is `synced`/`saving`/`local` and `data.loaded`.
- [ ] `./node_modules/.bin/tsc --noEmit` → clean.

### Task 3: Sheets

**Files:** Create `client/components/weekly/{PurchasesSheet,CategorySheets,GoalSheet,PotSheet}.tsx`. Modify `BudgetTab.tsx`.

- [ ] Purchases: "This week", plus "Last week" while it is open. Actions **Don't count it** / **Pay with my savings ($X)** (when short: "Pay $X from savings, $Y still counts"; disabled at $0) / **Count it again**.
- [ ] Categories and one-category editor as in the mockup, using `weeklyHistory`; "No average yet" under 2 weeks.
- [ ] Goal: $10 steps, minimum $10; **Start over** with a second-tap confirm ("Clear savings and start again").
- [ ] Pot: total, "saved since <date>", weeks newest first; empty state "Your first week is still going."
- [ ] `tsc --noEmit` → clean.

### Task 4: Verify and clean up

- [ ] `tsc --noEmit`, `vitest run`, `vite build` → all pass.
- [ ] Screenshot setup, main, over and each sheet at 390x844 from a temporary harness with fake data rendering the real `BudgetTab`; check console errors.
- [ ] Delete `zz-budget-preview.{html}` and `client/zz-budget-preview.{tsx,css}` and the harness.
