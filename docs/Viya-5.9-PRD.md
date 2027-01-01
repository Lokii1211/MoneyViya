# Viya 5.9 · Product requirements and release plan

**1 January 2027 • Baseline 5.8.0 • Web and closed Android pilot • Owner Lokesh • Engineering and QA in this repository**

## Decision

Build a review flow for recurring payments and prevent accidental duplicate entries. Users should finish a daily check in under a minute and know which charges are coming next. Test that hypothesis with Tamil and English speakers before spending on acquisition. Keep expense entry, correction of drafts, bill tracking, private exports and basic reminders free.

## People and moments

| Person | Situation | Useful outcome |
|---|---|---|
| First salary earner | Two subscriptions and an annual plan renew before payday | See next dates and a monthly equivalent with the original amounts |
| Student | Enters lunch manually, later pastes the bank SMS | Review a potential duplicate and keep one entry or explicitly add both |
| Family budget owner | A friend asks how the seven-day challenge works | Share the challenge link without sending amounts or merchant names |
| Tamil speaker | Asks about upcoming subscriptions in chat | Get a read-only answer in the chosen language and a way to review the list |

## Competitor review

Product pages describe capabilities. The trade-offs below are our design judgments. We did not benchmark the other apps on a device.

| Reference | Documented strength | Trade-off for this audience | Viya decision |
|---|---|---|---|
| [Moneyview](https://moneyview.in/money-view-app-faq) | Cash entry, bank activity and budgets in one place | A balance and a spending cap answer different questions | Label daily limits and separate renewals from posted spending |
| [axio](https://www.axio.co.in/blogs/managing-money-with-axio) | SMS tracking, bill reminders and monthly planning | Automatic SMS capture requires permission and a suitable phone | Start with entries already in Viya. Let users review pasted SMS |
| [Rocket Money](https://help.rocketmoney.com/en/articles/2185531-managing-your-bills-and-subscriptions) | Identifies recurring charges from linked accounts and permits manual additions | Unconnected payment sources still need user input | Suggest patterns from dated entries. Never claim a merchant cancellation |
| [YNAB](https://www.ynab.com/pricing) | Paid planning and sharing with up to five other people | A shared subscription alone does not define who may view household entries | Test individual value first. Design explicit household permissions separately |
| [Spendee](https://help.spendee.com/article/121-import-transactions) | Spreadsheet imports into cash wallets | Their help page warns of duplicate imports | Ask before adding a likely repeat. Keep an override for two legitimate purchases |

**Position to test** — “Innaiku evlo spend pannalaam? Adutha bill eppo?” A quick answer in Tamil or English using the entries a person chose to record. A manual history misses unlogged payments. Explain the coverage and let users add a plan directly.

## Scope and acceptance

| Priority | Requirement | Pass condition |
|---|---|---|
| P0 | Reliable entry | Editable receipt and pasted SMS drafts. Retry keeps one request ID for an uncertain save. Warn on likely repeats before writing. Cancel leaves the ledger unchanged |
| P0 | Trustworthy dates | Today in India reads as due today. An undated bill has no invented countdown. Show failed reads with retry, never as an empty account |
| P0 | Honest totals | Exclude paid and ordinary bills from active subscriptions. Weekly ₹100 gives ₹5,200/year and ₹433.33/month. Add integer paise before rounding |
| P0 | Correct state transitions | Prevent double taps. Confirm removing a record. Marking a renewal paid advances one cycle with a stale-date guard. No transfer or automatic transaction |
| P1 | Renewal review | Look back 120 India calendar days for repeated named expenses of equal amounts on separate dates. Explain evidence. Require explicit review of name, price, frequency and date |
| P1 | Daily use | Open from Money and Bills, see the next seven days, review in chat and manually track weekly, monthly and yearly plans. Keep inputs readable at 320px |
| P1 | Privacy | Keep detection within the signed-in session. No raw SMS, ledger details or financial values in analytics, invites or external AI calls for renewal queries |
| Later | Family, payments, device reminders | Separate pilot for consent and revocation, store billing and restoration, and real-device background delivery. No collection of subscription fees in this release |

## Daily interaction

1. Morning — Home → Daily Brief. Review the limit and upcoming bills. A planned renewal does not reduce the recorded expense total.
2. On purchase — Money → enter or import. Fix incorrect fields, review a possible repeat and save once.
3. Evening — mark a habit or no-spend day. Review the next seven days. Tracking a payment never instructs the provider to charge a card.
4. Weekly — review changes against equivalent weekdays. Share a private challenge voluntarily. No forced notifications, streak penalties or contact uploads.

## Risks and decisions

- Historical bill rows inherit a monthly default. Leave ordinary bills in Bills. Use explicit subscription records for tracking. Never recategorize or delete old data automatically.
- Equal prices can be coincidental. Require a consistent named history on at least three distinct dates. Show a suggestion separately from estimates. Annual detection needs longer history, so offer manual entry.
- Dates such as 31 January and 29 February need a calendar anchor. Clamp to the month end, then restore the original day when possible.
- Slow networks can leave a save uncertain. Make retries explicit, guard concurrent changes and refresh after failure. Test separately on two physical devices.
- A limited pilot cannot establish zero defects, acquisition, paid conversion or hosted concurrency. Avoid promising savings, silent bank access or a public store launch.

## Measurement and launch

| Decision | Measure and pilot threshold | Evidence |
|---|---|---|
| Is setup useful? | At least 70% of pilot signups complete an expense or no-spend day within 24 hours | Count distinct accounts, separate missing data and report sample size |
| Do people return? | Aim for D1 ≥40% and D7 ≥25% among eligible signups | [Existing cohort query](growth.sql). Compare acquisition paths after seven full days |
| Are suggestions trusted? | Ask at least five testers with sufficient history to label the suggestions. Investigate every false positive | Voluntary counts only. Never request receipts, balances or SMS screenshots |
| Can the product earn? | Test ₹149/month interest in advanced forecasting after repeated use. Paid target 10% of eligible active users remains a hypothesis | Count only successful purchases as paid. Verify cancellation, refunds and restore before enabling billing |
| Can distribution scale? | Organic calculator → first entry → seven-day challenge. Revisit 100k monthly users only after reliability and retention evidence | [Launch experiments](Viya-Launch.md). Compare cohorts, not raw link openings |

Release order is synthetic tests, web verification, signed bundle verification, closed Alpha and real-device feedback. Pause rollout on data loss, incorrect writes, cross-account visibility or reproducible startup crashes. Revert web to the prior verified deployment if needed. Halt the Android rollout and build a higher version code for any correction. See [release checklist](Viya-5.9-Checklist.md).
