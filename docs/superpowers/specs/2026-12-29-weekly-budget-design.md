# Weekly budget: design

Status: approved 2026-12-29, screen agreed from a clickable mockup.

Items marked **(my call)** were filled in by Claude and have not been agreed yet.

## Intent

"Keep on top of my money and spend wisely, not sporadically, and spend under a goal amount so I never overspend."

The Spend tab says what happened. The new Budget tab says whether it is still OK to buy something.

This reverses the 2026-11-13 decision to keep budgets and goals out of the navigation, because the need has changed.

## Goals

- One weekly goal, with optional weekly limits on any of the eight spend categories.
- See at a glance what is left this week.
- Going over costs something (next week shrinks). Holding back is rewarded (Saved grows).
- One-off purchases can be kept out of the week.

**Success (my call):** after setting up once, one look answers "can I afford this?", with no daily upkeep.

## Non-goals

Monthly or payday budgets, notifications, moving real money, named savings targets, shared budgets.

## Anti-goals (my call)

- Saved or a past week changing unexpectedly.
- Savings credited for weeks the bank never synced.
- A budget that needs manual entry to stay right.
- Scolding language.

## Rules

### Week
Sunday to Saturday, matching the weekly spend view. Purchases are placed by purchase date.

### What counts
Same definition of spending as the Spend tab, minus:
- **Bills:** rent, utilities, phone and internet, insurance, loan payments, fees and interest, taxes and giving, and any merchant detected as a monthly repeat **(my call: weekly repeats still count, so a regular coffee isn't treated as a bill)**.
- Purchases marked **Leave out of my week** or **Pay from Saved**.

Money sent to people counts, and can be left out. Pending purchases count. Refunds are ignored, as on Spend **(my call)**.

### Goal, over and under
For each week: `available = goal - owed from last week`, `result = available - spent`.
- `result >= 0`: it is added to Saved, and nothing is owed.
- `result < 0`: the shortfall is owed by next week. Saved is untouched.

If `available` is below zero, the week shows $0 and the rest carries on.

| Week | Available | Spent | Result | Saved |
|---|---|---|---|---|
| 1 | $250 | $210 | $40 under | $40 |
| 2 | $250 | $290 | $40 over | $40 |
| 3 | $210 | $195 | $15 under | $55 |

### Category limits
Optional, weekly, one per category, using the same exclusions. They warn only: no carry-over and no effect on Saved **(my call)**. Home & bills counts only its non-bill spending.

### Leaving purchases out
Set from the purchase details, and reversible.
- **Leave out of my week:** stops counting. Saved is unchanged.
- **Pay from Saved:** stops counting, and Saved drops by the amount. If Saved is too small, it pays what it can and the rest still counts, shown before confirming **(my call)**.

Either way the purchase still appears in Spend, monthly totals and balances. The Budget tab shows "N left out · $X" for the week, with the list.

Marks must survive a pending purchase becoming posted, when the bank can give it a new id. Match on id, then on merchant, amount and date.

### History
- The current and previous week recalculate as purchases arrive or are relabelled.
- Older weeks lock: their goal, spend and result are stored and never recalculated.
- A week locks only after a successful bank sync dated after it ended. Until then it stays open.
- Weeks missed because the app wasn't opened are filled in from synced history. Weeks older than that history are skipped.
- A lower goal applies from the current week; a higher one from next week. Earlier weeks keep their own goal.

### Starting
The budget starts with the week it is set up in. No savings are credited for earlier weeks. The suggested goal is the average weekly non-bill spending over up to 8 full weeks, rounded to $10; with under 2 full weeks there is no suggestion. Category suggestions use the same method. **Start over** clears Saved and anything owed, after confirming **(my call)**.

## Rule changes (changed 2026-12-29 after review)

These replace anything above or below that disagrees.
- **Locking:** a week locks only when every bank's last refresh has no later sync error, and some transaction is dated after the week ended.
- **Marks:** if the id is gone, match exactly, then same merchant within 3 days at 0.8x to 1.5x of the amount. One mark per purchase.
- **Bills:** a monthly repeat needs 3 charges, or 2 within 1% of each other. Bills are listed under Purchases and can be counted ("Count it").
- **Refunds:** a shop refund reduces the week it arrives in, only against a counted purchase there (same merchant, not before the budget began). Averages net all shop refunds.
- **Paying back:** at most 25% of the goal per week; the rest is carried. An underspend clears what is carried before it is saved.
- **First week:** goal times days left (including today) / 7, whole dollars; earlier purchases don't count. Start over does the same.
- **Unknown:** unsorted, or an unexplained peer payment. A shop paid with PayPal is not.
- **Wording:** "savings" everywhere; the home group is "Home (not bills)".
- **Goal changes (2026-12-29, second review):** a decrease applies now; an increase starts next week, so it can't erase an overspend. A goal lowered this week can go straight back to where the week began. Start over keeps this week's goal and any increase still to come.
- **Pace (2026-12-29, second review):** the bar marks how much of the week has gone, today included. A message appears when the share spent is more than 15 points past it, but not on the first or last day, or once over.
- **Owed (2026-12-29, second review):** one total for everything owed if the week ended now.
- **Realistic goal (2026-12-29, second review):** when 3 of the last 4 finished weeks spent more than the full goal, suggest the average, if it is higher than the goal from next week.
- **Savings pot (2026-12-29, second review):** it is a tally. No money moves in the bank.

## The screen

A fourth board space, **Budget**: jar icon in the same line style, pink band (`#c42a7c`). The racer drives to it like the others.

Three cards in the current board style (deed band, soft lines, no drop shadows), fitting a 390x844 screen without scrolling.

1. **This week** (red band): "Left to spend this week", the amount, "About $X a day until Saturday", a bar, "$spent" and "$available this week". Two buttons along the bottom: **Purchases (n)** and **Change goal**. When over: "Over this week by", the amount in red, and "Next week you'll have $X".
2. **Limits** (blue band): one row per limit with what is left or over, and a bar in the category colour. Tap a row to edit that limit. Button along the bottom: **All categories and averages**.
3. **Savings pot** (green band): the total and "See each week".

Sheets, each with its button in a fixed bottom bar:
- **Purchases:** this week's purchases, including left-out ones (struck through). Tap one for **Don't count it** / **Pay with my savings ($X)**, or **Count it again**.
- **Change goal:** minus and plus in $10 steps, and why this week differs when something is owed.
- **Categories:** all eight with their weekly average and limit, biggest average first.
- **One category:** type any amount, **Use my average, $X**, a chart of the last 8 full weeks with the limit as a dashed line and weeks over it in red, "You went over $X in n of the last 8 weeks", **Remove limit**.
- **Savings pot:** the total, "saved since <date>", then each week newest first: spent of goal, amount added, pot afterwards.

The average is over up to 8 full weeks, including weeks with nothing spent, using the same exclusions as the budget. With under 2 full weeks there is no average.

First visit shows setup: the suggested goal with minus and plus, optional category limits, **Start this week**.

## Constraints

- Vite, React, Tailwind, Supabase. No server changes expected.
- Settings, marks and locked weeks fit in the per-user JSON in `public.budgets`, so no database migration should be needed.
- Transactions are loaded for the last 180 days.
- The week calculation should be a pure, tested function in `client/lib`.

## Approaches considered

**Where it lives:** (A) a fourth tab, (B) top of Spend, (C) on Total. **A chosen:** one tap away, and it keeps "what happened" apart from "what I can still spend".

**Uneven weeks:** (A) fresh start, (B) carry over and under, (C) fixed goal with a savings pot. **B + C chosen:** underspend goes to Saved, overspend comes off next week.

**Recording weeks:** recalculate everything each time (Saved could shift months later), lock each week at once (misses late bank posts), or keep two weeks open and lock the rest. **The last is proposed (my call).**

## Left to the builder

Data shape, component structure, wording, animation, and how the last successful sync time is read.

## Houses (added 2026-12-29, approved from the mockup)

- Each category with a limit earns a house for every finished week spent at or under it, and loses one for a week over. 0 to 5; 5 is a hotel. A week with nothing spent counts as under.
- A week the bank hasn't caught up with counts for nothing until it does. This week never counts.
- A week is judged by the limits it began with. A limit set or changed during a week applies to warnings at once and to houses from next week.
- Budgets saved before houses count from the week they first meet them, or the next if they were set up partway through it. A new budget counts from its first whole week (this week if set up on a Sunday).
- Removing a limit hides its houses; weeks without a limit leave the count unchanged.
- Locked weeks keep no category spending, so their results go into a stored tally as they lock. Start over keeps earned houses.

## Free Parking (added 2026-12-29, approved from the mockup)

- Lists purchases left out of the week (not those paid from savings): this week, then everything earlier, newest first, with totals for this week and this calendar month.
- A choice can be undone for this week or last week while that week is unlocked; after that it is history.

## Chance (added 2026-12-29, approved from the mockup)

- One card a week, picked by rolling two dice. The first draw of the week stands, across devices.
- Every card is an insight: a true fact, then what is behind it or what it adds up to. Friendly, no advice.
- Cards: a category at least 20% and $5 under usual last week, and whether fewer or smaller purchases did it; a category that moved by 25% and $8 a week over two months; the most expensive day of the week; purchases under $10 added up over 4 weeks; a monthly payment due within 7 days, with the total of all of them; the shop gone back to most this month; last week the lowest of 4 or more; a category at 4 houses or with a hotel.
- Purchases in Free Parking or paid from savings are left out of every figure.
- A card stays up all week, so it gives dates, never "tomorrow".
- Facts about last week wait until the bank has caught up with it.
