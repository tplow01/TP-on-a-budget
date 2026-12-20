# Accuracy, weekly recap, and leaks — design

Date: 2026-12-19. Status: awaiting approval.

## Intent

Make the tracker something Thomas opens on his own, for himself. Three pieces, built in this order because the second and third depend on the first:

1. **Accuracy foundation.** Every purchase carries the date it was actually made and a specific label for what it was for.
2. **Weekly recap, in the app.** A Monday–Sunday summary in the board-game voice.
3. **Leaks ("money I'm losing").** Subscriptions and price rises, duplicate charges, fees and interest, and small habits with a yearly cost.

**Why:** the app only tells him where money went, and a recap or a leak finder built on wrong dates and coarse labels would be confidently wrong. Today a Friday dinner that posts Monday lands in the wrong week, one Blue Bottle correction does not fix the next ten, and coffee, groceries and rideshare all blur into "food" or "lifestyle".

## Goals

- A purchase is bucketed by the day it was authorized (swiped), not the day it posted.
- Every spending transaction gets one specific label (Coffee, Groceries, Rideshare, …) that still rolls up into the existing seven Monopoly bands.
- Correct a merchant once and every past and future charge from it follows.
- A weekly recap card inside the app, browsable back through the synced history.
- A Leaks view that puts a yearly cost on every item it reports.

## Non-goals

- Email, push notifications, a scheduled server job, a PWA install. The recap is computed live in the app.
- Budgets, category limits, savings goals, "safe to spend" (still out of the nav, per the tracker redesign).
- AI/LLM categorization. It would send transaction names to an outside service; rules plus Plaid's own detail come first.
- Detecting *unused* subscriptions. Bank data cannot show usage. Leaks shows "last charged" instead.
- Editing a transaction's date by hand.

## Anti-goals

- A review gate that blocks anything. Unsorted items are an optional queue; the app is fully usable with every one of them unanswered.
- Shaming copy about habits. The recap and Leaks state facts and cost, nothing more.
- Losing the Monopoly skin. New surfaces use existing bands, 4px rules and hard shadows.

## Constraints

- Frontend-only Vite app plus the existing `plaid` Edge Function and Supabase. No new servers.
- Plaid already requests `days_requested: 180`, but the app reads only 90 days. The client window moves to 180 so price-rise detection has enough history.
- `pnpm` is not on PATH; use `corepack pnpm`.
- Mobile-first, 480px max shell in `pages/Index.tsx`.
- Per-user rows are protected by RLS, as in `transaction_categories`.

## Approaches considered

**For "what it was for":**

- **A. Merchant rules plus finer labels (picked).** One correction becomes a rule for the merchant. Plaid's detailed category is mapped to the finer labels. Deterministic, free, private.
- **B. A, plus an AI model guessing unknown merchants.** Rejected for now: sends names to an external service and adds cost. Revisit only if the "needs a look" queue stays long after A.
- **C. Per-transaction edits only (what exists today).** Rejected: the main complaint.

**For "when":** there is one sensible way, so no alternatives. Store Plaid's `authorized_date` (and `datetime` when given) and use the purchase date everywhere spending is bucketed. Income keeps the posted date, since pay lands when it posts.

**For the recap's home:** on the Total tab as the top card, with a week stepper, rather than a fourth tab (the nav stays three tabs) or a settings page (nothing to go out of the way for).

## Decided design

### 1. Accuracy foundation

**Data (migration, new file under `supabase/migrations/`)**

- `transactions` adds: `authorized_date date`, `datetime timestamptz`, `pfc_confidence text`.
- New table `merchant_rules (user_id, merchant_key, label, updated_at)`, primary key `(user_id, merchant_key)`, same RLS policies as `transaction_categories`.
- `transaction_categories.category` now stores a label id (existing seven-band values stay valid and map to themselves).
- Backfill: the migration sets `plaid_items.cursor = null` so the next sync re-pulls the whole 180 days; the upsert on `transaction_id` is idempotent. After the next `refresh`, existing rows gain the new columns.

**Edge function (`supabase/functions/plaid/index.ts`)**

- `syncTransactions` row mapping adds `authorized_date`, `datetime` (from `t.datetime ?? t.authorized_datetime`), and `pfc_confidence` (`personal_finance_category.confidence_level`).

**Client**

- `Txn` gains the four fields. New `purchaseDate(t) = t.authorized_date ?? t.date`. All spending aggregation, the daily calendar, recurring detection, and the recap use it. Income uses `t.date`.
- `readTransactions` window is 180 days.
- **Labels.** New `lib/labels.ts`: `LabelId`, a `LABELS` list, each label belonging to one existing `CategoryId` band, plus a Plaid-detailed → label map and a Plaid-primary → label fallback. The seven bands stay for colour and roll-up; labels are the drill-down.
- **Resolution order in `categoryOf`:** per-transaction override → merchant rule → Plaid detailed map → Plaid primary map → `unsorted`. Existing behaviour is kept for card payments (not spending) and transfers (not spending, except peer payments).
- **Merchant key.** `merchantKey` strips processor prefixes (`SQ *`, `TST*`, `SP `, `PAYPAL *`), trailing city/state and reference numbers, and folds `AMZN Mktp` variants into Amazon. Tests use real distinct names sampled from the user's `transactions` table.
- **Peer payments (Venmo/Zelle/Cash App/PayPal)** are never merchant-ruled, because the merchant is the app, not the person. They always get a per-transaction answer.
- **"Needs a look" strip** on the Spending tab: up to five items, newest and largest first, where the label is `unsorted`, `pfc_confidence` is LOW/UNKNOWN, or it is a peer payment with no label. One tap picks a label; for non-peer merchants the default is "apply to all {merchant}", which writes a rule. It never blocks navigation.
- Label chip on `TxnRow` and a change-label sheet reachable from any transaction.

**Proposed labels (my call; wording is the builder's to tune)**

| Band | Labels |
|---|---|
| Fixed bills | Rent, Insurance, Fees & interest |
| Variable bills | Utilities, Phone & internet |
| Food | Groceries, Eating out, Coffee, Delivery |
| Lifestyle | Going out (bars, events), Transport (rideshare, transit, gas, parking), Travel, Shopping, Entertainment, Home, Services |
| Health & wellness | Gym & fitness, Medical, Personal care |
| Venmo & Zelle | Sent to people |
| Buffer | Unsorted |

"Subscription" is deliberately not a label. A label says what it was for (Netflix is Entertainment); recurring detection says how often. Leaks and the Spending recurring lens show subscriptions.

### 2. Weekly recap

- New `lib/recap.ts`: a pure function `recap(txs, rules, overrides, weekStart)` returning: range, total spent, change vs the previous week and vs the 4-week average, top three labels, biggest purchase, busiest and quietest days (by purchase date), merchants new this week, income that landed, and any leak flags found that week.
- Weeks run Monday–Sunday. On Mondays the card shows the last full week; midweek it shows the last full week with a "this week so far" line. A stepper goes back through the synced history.
- Copy is template-generated, no LLM, in light board-game language ("You passed GO", "Landed on Uber Eats 4 times"). Numbers come first; flavour is secondary.
- Lives at the top of the Total tab. Empty states: no bank linked, or fewer than seven days of data.
- Because it is computed live, relabelling a merchant updates every past recap.

### 3. Leaks

- New `lib/leaks.ts`, four detectors, each returning an item with a yearly cost:
  1. **Subscriptions.** Existing `detectRecurring`, extended with a biweekly cadence. A looser pass catches price rises: three or more occurrences where the latest amount is at least 3% above the previous one. Also flags a new recurring charge first seen in the last 30 days. Shows "last charged".
  2. **Duplicate charges.** Same merchant and amount within three days, outside any recurring group.
  3. **Fees and interest.** Plaid `BANK_FEES` (overdraft, ATM, foreign transaction, late, interest charged) summed over the window and annualized.
  4. **Habits.** The three labels with the highest count × frequency among Coffee, Delivery, Eating out, Going out, Shopping, shown as "N times, $X/month, $Y/year". Stated as cost, no judgement.
- Surface: a Leaks card on the Spending tab under the headline, expanding to the full list. Total yearly figure at the top.

## Testing

- Unit tests (Vitest, like `recurring.test.ts`): `categoryOf` resolution order; `merchantKey` on sampled real names; purchase-date month and week bucketing, including a Friday authorization posting the following Monday and a month-end charge posting next month; recap numbers on a fixed fixture; each leak detector, including price-rise and duplicate edge cases.
- Manual check after deploy (the dev environment has no sign-in): run `refresh`, confirm the backfill filled `authorized_date`, spot-check ten recent purchases against the bank app.

## Order and slices

Three independently shippable slices: (1) foundation, (2) recap, (3) leaks. Slice 1 first. Before building slices 2 and 3, show an HTML mockup of the recap card, the needs-a-look strip and the Leaks card (Thomas reviews the look before code).

## Left to the builder

Exact label wording and the Plaid-detailed mapping table; the label chip and change-label sheet design within the skin; recap copy templates; the 3% and three-day thresholds if real data suggests better; whether the recap stepper uses swipe or arrows.

## Calls I made (not yet agreed)

- Purchase date for spending, posted date for income.
- Labels roll into the existing seven bands; "Subscription" is a lens, not a label.
- Peer payments are never merchant-ruled.
- No AI categorization; no email or push.
- Recap on the Total tab, Leaks on the Spending tab, Monday–Sunday weeks.
- Window moves from 90 to 180 days.
- No `merchant_entity_id`: Plaid's `merchant_name` is already normalized for recognized merchants, so the entity id adds nothing. The fragmentation is in unrecognized raw names, which the name cleanup handles.
- Two extra labels, Loan payments and Taxes & giving (Fixed band), so those charges keep their current band; insurance moves to Fixed bills.
