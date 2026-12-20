# Accuracy Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every spending transaction is bucketed by the day it was authorized and carries one specific label (Coffee, Groceries, …) that rolls up into the existing seven Monopoly bands, with merchant rules so one correction fixes a merchant everywhere.

**Architecture:** Plaid's `authorized_date` and confidence level are stored and a `purchaseDate()` helper replaces `t.date` in every spending calculation. A new `lib/labels.ts` maps Plaid categories to labels and labels to bands. Merchant rules are merged into the existing per-transaction `CategoryOverrides` map at load time, so every existing `categoryOf(t, overrides)` call site keeps working unchanged.

**Tech Stack:** Vite + React + TypeScript, Vitest, Supabase (Postgres + RLS + one Deno Edge Function `plaid`), Tailwind with the Monopoly skin.

**Spec:** `docs/superpowers/specs/2026-12-19-accuracy-recap-leaks-design.md` (slice 1 only; recap and leaks are separate plans).

All paths below are relative to `apps/vite/`. Run tests with `corepack pnpm exec vitest run <file>` and typecheck with `corepack pnpm typecheck` (plain `pnpm` is not on PATH).

## Global Constraints

- No new servers: frontend plus the existing `plaid` Edge Function and Supabase.
- Seven bands (`CategoryId`) are unchanged; labels roll up into them. `categoryOf` keeps returning a band.
- Income uses the posted `date`; spending uses `purchaseDate(t)`.
- Peer payments (Venmo/Zelle/Cash App/PayPal) are never merchant-ruled.
- The "needs a look" strip never blocks anything.
- Per-user rows use RLS exactly like `transaction_categories` (select/insert/update/delete own).
- Monopoly skin: 4px rules, hard offset shadows, band-coloured headers, Montserrat caps, Space Mono numbers; mobile-first, 480px max.
- Window moves from 90 to 180 days (`useTransactions(180, …)`).
- Commits go on a feature branch `accuracy-foundation`, never on `master`. Do not run anything against production Supabase without asking Thomas first.

## Review Focus

- A transaction with no `authorized_date` (pending, not yet re-synced, or the bank gives none) must fall back to `date`, never to `undefined`/"Invalid Date".
- A charge authorized in one month and posted in the next (e.g. 2026-11-30 authorized, 2026-12-02 posted) counts in the authorized month for spend but a deposit stays in its posted month.
- Existing saved overrides hold old band ids (`"food"`, `"lifestyle"`…). They must still resolve to that band, keep the Plaid label when it belongs to that band, and never crash.
- A merchant rule must lose to an explicit per-transaction override, must never be created or applied for peer-app merchants, and must never be created for the nameless key `"Unknown"`.
- Refunds (negative amounts) and card payments must never appear in "needs a look" or be counted as spending.

## File Structure

- Create `supabase/migrations/20261220000000_accuracy_foundation.sql`: new columns, `merchant_rules`, cursor reset.
- Modify `supabase/functions/plaid/index.ts`, `supabase/plaid.sql`: store new fields.
- Create `client/lib/labels.ts`: taxonomy, Plaid mapping, band roll-up.
- Create `client/lib/merchant.ts`: `merchantKey` (moved from `insights.ts`, improved).
- Create `client/lib/rules.ts`: merchant rule read/write and merge into overrides.
- Create `client/lib/needsLook.ts`: unresolved-transaction selection.
- Modify `client/lib/transactions.ts`, `insights.ts`, `recurring.ts`, `hooks/useTrackerData.ts`, `hooks/useTransactions.ts`, `components/budget/DailySpend.tsx`, `components/tracker/TxnRow.tsx`, `SpendTab.tsx`; create `components/tracker/NeedsALook.tsx`.
- Tests: `client/lib/transactions.test.ts`, `labels.test.ts`, `merchant.test.ts`, `rules.test.ts`, `needsLook.test.ts`.

---

### Task 1: Database, sync, and spec correction

**Files:**
- Create: `supabase/migrations/20261220000000_accuracy_foundation.sql`
- Modify: `supabase/functions/plaid/index.ts:89-100` (row mapping), `supabase/plaid.sql` (mirror the new statements)
- Modify: `../../docs/superpowers/specs/2026-12-19-accuracy-recap-leaks-design.md`

**Interfaces:**
- Produces: `transactions.authorized_date date`, `transactions.datetime timestamptz`, `transactions.pfc_confidence text`; table `merchant_rules(user_id uuid, merchant_key text, label text, updated_at timestamptz)` with primary key `(user_id, merchant_key)`.

- [ ] **Step 0:** `git switch -c accuracy-foundation`.
- [ ] **Step 1: Migration.** Add the three nullable columns with `add column if not exists`. Create `merchant_rules` with the same four RLS policies as `20261109010000_transaction_categories.sql` (own rows only, `(select auth.uid()) = user_id`). End with `update public.plaid_items set cursor = null;` and a comment that this forces a full 180-day re-pull so existing rows gain the new columns (upsert on `transaction_id` is idempotent). Mirror the same statements in `supabase/plaid.sql`.
- [ ] **Step 2: Edge function.** In the `rows` mapping add `authorized_date: t.authorized_date ?? null`, `datetime: t.datetime ?? t.authorized_datetime ?? null`, `pfc_confidence: t.personal_finance_category?.confidence_level ?? null`.
- [ ] **Step 3: Spec correction.** The spec says to add and key on `merchant_entity_id`. Plaid's `merchant_name` is already normalized for recognized merchants, so the entity id adds nothing; the fragmentation is in unrecognized raw names. Remove `merchant_entity_id` from the spec's migration list, edge-function list, and merchant-key bullet (name cleanup only), and add a line under "Calls I made".
- [ ] **Step 4: Verify.** Read the migration back for syntax; `corepack pnpm typecheck` still passes. (No automated test: SQL and Deno code are outside Vitest. Real verification is Task 9.)
- [ ] **Step 5: Commit** `feat: store authorized date and confidence, add merchant_rules`.

---

### Task 2: Purchase-date bucketing

**Files:**
- Modify: `client/lib/transactions.ts` (`Txn`, new `purchaseDate`, `actualByCategory`), `client/lib/insights.ts:44,55,57,78,88,90,116-117`, `client/lib/recurring.ts` (every `t.date` / `.date` use), `client/components/tracker/SpendTab.tsx:59,65`, `client/components/budget/DailySpend.tsx:22`, `client/hooks/useTrackerData.ts` (`useTransactions(180, userId)`), `client/lib/transactions.ts` `readTransactions` select list
- Test: `client/lib/transactions.test.ts`

**Interfaces:**
- Produces: `Txn` gains optional `authorized_date?: string | null`, `datetime?: string | null`, `pfc_confidence?: string | null` (optional so existing fixtures still compile); `export function purchaseDate(t: Pick<Txn, "date" | "authorized_date">): string`.
- Income (`incomeTxns`, `IncomeTab`) keeps `t.date`. `findPayment` keeps `t.date`.

- [ ] **Step 1: Write failing tests** in `transactions.test.ts` (fixture builder like `recurring.test.ts`):
  - `purchaseDate falls back to date when authorized_date is null or missing`
  - `purchaseDate prefers authorized_date`
  - `actualByCategory counts a Nov 30 authorization posted Dec 2 in November, not December`
  - `incomeTxns keeps a deposit in its posted month even with an earlier authorized_date`
  - `sameDaysCompare buckets by purchase date` (authorized Fri, posted Mon across the day cap)
  - `detectRecurring computes gaps from purchase dates`
- [ ] **Step 2:** Run `corepack pnpm exec vitest run client/lib/transactions.test.ts`. Expected: FAIL (`purchaseDate` not exported).
- [ ] **Step 3: Implement** `purchaseDate` and replace `t.date` with `purchaseDate(t)` in the listed spending/recurring/calendar/month-filter sites. Add the three fields to the `readTransactions` select. Raise the window to 180.
- [ ] **Step 4:** Run the new test file plus `corepack pnpm test`. Expected: all PASS (existing insights/recurring/networth tests unchanged).
- [ ] **Step 5: Commit** `feat: bucket spending by purchase date`.

---

### Task 3: Labels taxonomy

**Files:**
- Create: `client/lib/labels.ts`
- Test: `client/lib/labels.test.ts`

**Interfaces:**
- Produces:
  - `type LabelId = "rent"|"insurance"|"loans"|"government"|"fees"|"utilities"|"phone_internet"|"groceries"|"eating_out"|"coffee"|"delivery"|"going_out"|"transport"|"travel"|"shopping"|"entertainment"|"home"|"services"|"gym"|"medical"|"personal_care"|"sent_to_people"|"unsorted"`
  - `interface LabelMeta { id: LabelId; name: string; band: CategoryId }`, `const LABELS: LabelMeta[]`
  - `labelById(id: LabelId): LabelMeta`, `bandOf(id: LabelId): CategoryId`, `isLabelId(s: string): s is LabelId`
  - `const BAND_DEFAULT_LABEL: Record<CategoryId, LabelId>` (fixed→rent, variable→utilities, food→eating_out, lifestyle→shopping, health→personal_care, transfers→sent_to_people, buffer→unsorted)
  - `plaidLabel(t: Pick<Txn, "pfc_primary"|"pfc_detailed"|"name"|"merchant_name">): LabelId | null` (null = not spending: income, transfers, card payments)

Plan decision beyond the spec table: two extra labels, `loans` and `government` (Taxes & giving), both in the Fixed band, so `LOAN_PAYMENTS` and `GOVERNMENT_AND_NON_PROFIT` keep rolling up where they do today. Insurance moves from Lifestyle to Fixed, which matches the Fixed-bills tagline.

- [ ] **Step 1: Write failing tests:** `every label belongs to one of the seven bands`; `plaidLabel maps FOOD_AND_DRINK_COFFEE to coffee`, `…_GROCERIES to groceries`, `…_RESTAURANT to eating_out`; `TRANSPORTATION_TAXIS_AND_RIDE_SHARES to transport`; `RENT_AND_UTILITIES_RENT to rent`, `…_GAS_AND_ELECTRICITY to utilities`, `…_INTERNET_AND_CABLE and …_TELEPHONE to phone_internet`; `GENERAL_SERVICES_INSURANCE to insurance`; `BANK_FEES_OVERDRAFT_FEES to fees`; `PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS to gym`; `a DoorDash or Uber Eats merchant_name maps to delivery whatever Plaid says`; `LOAN_PAYMENTS_CREDIT_CARD_PAYMENT, INCOME_*, TRANSFER_IN_* return null`; `an unknown primary returns unsorted`.
- [ ] **Step 2:** Run `corepack pnpm exec vitest run client/lib/labels.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** Resolution inside `plaidLabel`: delivery name-hint regex (`doordash|uber ?eats|grubhub|postmates|seamless|caviar`) → exact `pfc_detailed` map → `pfc_primary` fallback (FOOD_AND_DRINK→eating_out, MEDICAL→medical, PERSONAL_CARE→personal_care, ENTERTAINMENT→entertainment, TRAVEL→travel, TRANSPORTATION→transport, GENERAL_MERCHANDISE→shopping, GENERAL_SERVICES→services, HOME_IMPROVEMENT→home, RENT_AND_UTILITIES→utilities, LOAN_PAYMENTS→loans, GOVERNMENT_AND_NON_PROFIT→government, BANK_FEES→fees, INCOME/TRANSFER_IN/TRANSFER_OUT→null) → `unsorted`. Detailed map covers every code named in the tests plus the rest of the FOOD_AND_DRINK, TRANSPORTATION, ENTERTAINMENT (sporting events, amusement parks and museums, and beer/wine/liquor → going_out) and GENERAL_MERCHANDISE families; exact wording of display names is the implementer's to tune.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat: labels taxonomy`.

---

### Task 4: Merchant key cleanup

**Files:**
- Create: `client/lib/merchant.ts`, `client/lib/merchant.test.ts`
- Modify: `client/lib/insights.ts:10-17` (delete the function, add `export { merchantKey } from "./merchant"` so existing imports keep working)

**Interfaces:**
- Produces: `merchantKey(t: Pick<Txn, "merchant_name" | "name">): string` (same signature as today; imports `Txn` as a type only, to avoid a cycle with `transactions.ts`).

- [ ] **Step 1: Write failing tests** (each expects the display-cased key): `"SQ *BLUE BOTTLE COFFEE"→"Blue Bottle Coffee"`, `"TST* Sweetgreen"→"Sweetgreen"`, `"SP LOFTMAGAZINE"→"Loftmagazine"`, `"PAYPAL *SPOTIFY"→"Spotify"`, `"AMZN Mktp US*2K4AB1"` and `"AMAZON.COM*1X2Y3"` both →`"Amazon"`, `"Blue Bottle #123 SAN FRANCISCO CA"→"Blue Bottle"`, a non-empty `merchant_name` wins over `name`, both empty →`"Unknown"`, and the previous behaviours (`"Shop 42"→"Shop"`, `"Trader Joes #55"→"Trader Joes"`).
- [ ] **Step 2:** Run `corepack pnpm exec vitest run client/lib/merchant.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement:** move and extend the cleaner: strip leading processor prefixes (`SQ *`, `TST*`, `SP `, `PAYPAL *`, `PP*`, `GOOGLE *`), fold Amazon variants, strip trailing reference codes, `#nnn`, and trailing `CITY ST`. Keep title-casing.
- [ ] **Step 4:** Run `corepack pnpm test`. Expected: all PASS.
- [ ] **Step 5 (optional, ask Thomas):** paste ~30 real distinct names from his `transactions` table into the test file as extra cases.
- [ ] **Step 6: Commit** `feat: cleaner merchant keys`.

---

### Task 5: Label-aware category resolution

**Files:**
- Modify: `client/lib/transactions.ts` (`CategoryOverrides`, `categoryOf`, `setCategoryOverride`; delete `PRIMARY_MAP`/`DETAIL_MAP`)
- Test: `client/lib/transactions.test.ts` (extend)

**Interfaces:**
- Consumes: `plaidLabel`, `bandOf`, `isLabelId`, `BAND_DEFAULT_LABEL`, `LabelId` from Task 3.
- Produces: `type CategoryOverrides = Record<string, CategoryId | LabelId>`; `labelOf(t, overrides?): LabelId | null`; `categoryOf(t, overrides?): CategoryId | null` (unchanged signature, now `labelOf` → `bandOf`); `setCategoryOverride(transactionId: string, category: CategoryId | LabelId | null): Promise<void>`.
- Resolution: override that is a label id → that label; override that is a band id → the Plaid label if it belongs to that band, else `BAND_DEFAULT_LABEL[band]`; otherwise `plaidLabel`. Card payments stay `null`; `TRANSFER_OUT` from a peer app → `sent_to_people`.

- [ ] **Step 1: Write failing tests:** `a per-transaction label override beats the Plaid label`; `a legacy band override "food" keeps coffee for a FOOD_AND_DRINK_COFFEE txn`; `a legacy band override "health" on a coffee txn resolves to personal_care`; `credit-card payment returns null even with no override`; `TRANSFER_OUT via Venmo returns sent_to_people and band transfers`; `unknown primary returns unsorted and band buffer`; `INCOME returns null`; `categoryOf still returns the same band as before for rent (fixed) and utilities (variable)`.
- [ ] **Step 2:** Run the file. Expected: FAIL.
- [ ] **Step 3: Implement** per the Interfaces block. Existing `insights.test.ts` and `recurring.test.ts` must still pass unmodified.
- [ ] **Step 4:** Run `corepack pnpm test` and `corepack pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: label-aware category resolution`.

---

### Task 6: Merchant rules

**Files:**
- Create: `client/lib/rules.ts`, `client/lib/rules.test.ts`
- Modify: `client/hooks/useTrackerData.ts` (read rules in the same `Promise.all`; return effective `overrides` via `withRules`, plus `rules`)

**Interfaces:**
- Consumes: `merchantKey` (Task 4), `peerApp`/`CategoryOverrides` (Task 5), `LabelId`.
- Produces:
  - `type MerchantRules = Record<string, LabelId>`
  - `isRuleable(key: string): boolean` (false for `"Unknown"` and any key containing a peer app name)
  - `readMerchantRules(): Promise<MerchantRules>`
  - `setMerchantRule(key: string, label: LabelId | null): Promise<void>` (no-op when not ruleable; `null` deletes)
  - `withRules(txs: Txn[], perTxn: CategoryOverrides, rules: MerchantRules): CategoryOverrides` (per-transaction entries win; skips peer-app transactions and non-ruleable keys)

- [ ] **Step 1: Write failing tests for `withRules` and `isRuleable`:** `rule applies to every transaction from that merchant including older ones`; `a per-transaction override beats the rule`; `peer-app transactions never receive a rule`; `Unknown is not ruleable`; `no rule leaves the Plaid label in place`.
- [ ] **Step 2:** Run `corepack pnpm exec vitest run client/lib/rules.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the module (Supabase upsert on `(user_id, merchant_key)`, delete on `null`, mirroring `setCategoryOverride`). In `useTrackerData`, compute `overrides` as `withRules(txs ?? [], perTxn, rules)` with `useMemo`; keep `rules` in the returned bag.
- [ ] **Step 4:** Run `corepack pnpm test` and `corepack pnpm typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: merchant rules`.

---

### Task 7: Relabel UI and labels in Spending

**Files:**
- Modify: `client/components/tracker/TxnRow.tsx`, `client/components/tracker/SpendTab.tsx` (`recategorise` at line ~61 and the three `TxnRow` usages), any other `TxnRow` caller (`grep -rn "<TxnRow" client`), `client/lib/insights.ts` (add `spendByLabel`)
- Test: `client/lib/insights.test.ts` (extend)

**Interfaces:**
- Consumes: `LABELS`, `labelOf`, `setMerchantRule`, `setCategoryOverride`, `isRuleable`, `purchaseDate`.
- Produces: `spendByLabel(txs: Txn[], month: string, overrides?: CategoryOverrides): Array<{ label: LabelId; total: number; count: number }>` sorted by `total` descending, purchase-date month filtering, spending only. `TxnRow` props become `{ t, account?, label: LabelId | null, onRelabel: (id: string, label: LabelId, applyToMerchant: boolean) => void }`.

- [ ] **Step 1: Write failing test** `spendByLabel groups by label and sorts by total` and `spendByLabel ignores refunds and card payments`; run it, expect FAIL; implement `spendByLabel`; expect PASS.
- [ ] **Step 2: TxnRow:** show the purchase date (`purchaseDate`), a small label chip, and "Posted {date}" in the expanded area only when it differs. Replace the "Move to" band select with a label select using `<optgroup>` per band, plus a checkbox "Apply to all {merchant}" (default on, hidden when `!isRuleable(merchantKey(t))`).
- [ ] **Step 3: SpendTab:** `relabel(id, label, applyToMerchant)` → if applying: `setMerchantRule(key, label)` and clear that transaction's own override; else `setCategoryOverride(id, label)`. Both then dispatch `BANK_UPDATED_EVENT`. In each category card show the label subtotals from `spendByLabel` as a one-line list.
- [ ] **Step 4:** `corepack pnpm typecheck && corepack pnpm test`. Expected: PASS. Manual: run `corepack pnpm dev`, open Spending, expand a row, change its label with and without "Apply to all", and confirm totals update. Real data needs sign-in; if unavailable say so rather than claiming a visual check.
- [ ] **Step 5: Commit** `feat: label picker, merchant-wide relabel, label subtotals`.

---

### Task 8: "Needs a look" strip

**Files:**
- Create: `client/lib/needsLook.ts`, `client/lib/needsLook.test.ts`, `client/components/tracker/NeedsALook.tsx`
- Modify: `client/components/tracker/SpendTab.tsx` (render the strip under the headline)

**Interfaces:**
- Produces: `needsALook(txs: Txn[], overrides: CategoryOverrides, now?: Date, limit?: number): Txn[]` with defaults `now = new Date()`, `limit = 5`. Included: amount > 0, purchase date within 30 days of `now`, not already in `overrides`, and (`labelOf` is `unsorted` OR `pfc_confidence` is `LOW`/`UNKNOWN` OR it is a peer payment). Sorted by amount descending.

- [ ] **Step 1: Write failing tests:** `includes unsorted, low-confidence and peer payments`; `excludes a transaction already in overrides (per-transaction or merchant rule)`; `excludes negative amounts (refunds) and credit-card payments`; `excludes anything older than 30 days by purchase date`; `caps at five and sorts by amount descending`.
- [ ] **Step 2:** Run `corepack pnpm exec vitest run client/lib/needsLook.test.ts`. Expected: FAIL; implement; expect PASS.
- [ ] **Step 3 (gate):** Before writing `NeedsALook.tsx`, make an HTML mockup of the strip in the Monopoly skin and show it to Thomas (he has asked to see mockups before UI is built). Do not proceed until he approves the look.
- [ ] **Step 4:** Build the component to the approved mockup: each item is merchant, amount, purchase date, and one-tap label chips for the likeliest labels plus "More…" opening the same label select; choosing writes a rule (non-peer) or a per-transaction override (peer). Dismissable; absent when empty.
- [ ] **Step 5:** `corepack pnpm typecheck && corepack pnpm test && corepack pnpm build`. Expected: all succeed.
- [ ] **Step 6: Commit** `feat: needs-a-look strip`.

---

### Task 9: Deploy and verify (ask Thomas first)

- [ ] **Step 1:** Ask Thomas before touching production. Then apply the migration (`supabase db push`) and deploy the function (`supabase functions deploy plaid`).
- [ ] **Step 2:** In the app, trigger a sync (profile sheet → sync). Expected: transactions re-pull; confirm with SQL `select count(*) filter (where authorized_date is not null) as with_auth, count(*) as total from transactions;` that `with_auth` is large.
- [ ] **Step 3:** Spot-check ten recent purchases against the bank app: date shown matches the swipe date, label is sensible. Relabel one merchant with "Apply to all" and confirm older charges from it change.
- [ ] **Step 4:** Report what passed and what did not.
