# Viya 5.9 · Release checklist

Prepared 1 January 2027 before implementation. A checked planning item means the requirement has been defined. Attach evidence to the release report for each executed test.

## Planning baseline

- [x] Read the [PRD and competitor review](Viya-5.9-PRD.md). Separate free features, pilot targets and future paid work.
- [x] Inspect metadata for bills, transaction dates, duplicate keys and reminders. Avoid reading customer records.
- [x] Confirm 5.8.0 as the earlier signed build. Restrict Android distribution to closed Alpha.
- [x] Identify incorrect dates, weekly cost calculation, ambiguous monthly defaults and missing draft correction.

## Engineering gates

- [x] Verify IST midnight, year rollover, leap February, month ends, weekly projections and paid/undated bills.
- [x] Confirm detection ignores income, generic notes, same-day copies and mismatched amounts. Verify a pattern never triggers a write.
- [x] Test manual additions, duplicate override and cancellation, editable receipt and SMS drafts, failed reads and stale saves.
- [x] Verify server account scoping, amount validation, guarded date updates and retry behavior using synthetic fixtures.
- [x] Verify renewal chat answers without model calls or writes. Check Tamil and English.
- [x] Run frontend tests, production build, backend checks, dependency audits, responsive Chromium journeys and Android launch. Record warnings separately.
- [x] Confirm Vercel production commit and signed Android bundle identity. Change the existing retry only after verification.

## Evidence from 1 January 2027

| Check | Evidence and scope |
|---|---|
| Planning first | [Planning commit](https://github.com/Lokii1211/MoneyViya/commit/ca33d9e78f692152b39a0b107f20a5a5d8bf913d) preceded [5.9.0 implementation](https://github.com/Lokii1211/MoneyViya/commit/42fc99c35d5ebf1d5cef34fe8f48c9c6cad8b881) |
| Build and dependency checks | [CI](https://github.com/Lokii1211/MoneyViya/actions/runs/53139249773) passed. Local checks passed 71 frontend tests and 14 account tests. Optional staging skipped when credentials are absent |
| Browser | [Chromium pilot](https://github.com/Lokii1211/MoneyViya/actions/runs/53139536008) tested the editable receipt draft with a simulated response, SMS, duplicate cancel and override, Tamil and English chat, a stale date rejection, bill retry, category reports and reminder export. No provider accuracy or physical-device claims |
| Isolated capacity | [Runner](https://github.com/Lokii1211/MoneyViya/actions/runs/53139249808) completed 1,050 simulated journeys with 3,150 successful HTTP responses. The 95th percentile was 2.548 seconds including queuing. Hosted capacity, production network limits and AI quotas remain unverified |
| Web | [Viya](https://heyviya.vercel.app) production alias verified on the feature commit and subsequent test-only commit with the same frontend tree |
| Android | [Build and launch](https://github.com/Lokii1211/MoneyViya/actions/runs/53139249770) opened the bundled landing screen on an Android 15 emulator. Verified package com.heyviya.app, version 5.9.0, code 50900, archive digest, signed bundle contents and upload certificate. The existing closed-test retry points at this signed bundle for 2 January 2027 at 19:30 IST. Play acceptance is pending |

**Outstanding engineering work.** The feature commit's advisory scan reported 220 Ruff findings, 154 ESLint findings and 33 medium-severity Bandit URL-opening reviews. These counts include legacy code, tests and formatting. They do not represent a confirmed incident. Triage the URL call sites, then fix lint debt and strengthen release gates. Same-day duplicate checks use entries loaded in the current view. A separate device can add an entry after that read. A matching request ID protects retries of the same submission. Independent manual entries require user review.

## Pilot and public release gates

- [ ] Confirm Play upload acceptance, closed release status, tester list and opt-in link before sending invitations.
- [ ] Test on physical Android phones including one low-memory model. Check mic denial, noisy speech, camera rotation, dark receipts, TalkBack, large text, cold start and network loss during save.
- [ ] Verify reminder delivery with screen locked, after reboot and on sign-out. Verify no new notifications without opt-in.
- [ ] With isolated accounts test simultaneous updates, recovery, deletion and consent revocation. Investigate any incorrect totals or exposure immediately.
- [ ] Review remaining static-analysis warnings. Test authorized staging capacity, including writes and quota errors. Do not load test customer accounts.
- [ ] Collect seven-day feedback. Record build, device, reproduction steps and impact without private entries. Check retention denominators before making marketing claims.
- [ ] Verify store disclosures, support and deletion links. Validate payment purchase, cancellation and restoration in a sandbox before charging. Obtain Play production access before a public rollout.

## Pilot diary for testers

Use sample amounts and a separate test account. Skip any permissions you do not want to grant. Share only an issue description and the steps to reproduce it.

| Day | Task | Expected result |
|---|---|---|
| 1 | Set ₹500 as the daily cap. Add lunch ₹180 and bus ₹35 | ₹285 left on Home, Money and Daily Brief |
| 2 | Add a sample ₹42.35 expense twice within one day using the same category and note. Cancel the second save | One entry. Confirm a genuine second purchase only if intended |
| 3 | Go to Money → Renewals. Add a sample ₹100 weekly plan due today | ₹100 in the next seven days, ₹433.33 monthly average, ₹5,200 yearly estimate with no other plans |
| 4 | Ask “my subscriptions” and “என் சந்தாக்கள்” in the respective languages. Review the plan and confirm one cycle | Due date moves seven days. The ledger stays unchanged |
| 5 | Test a sample receipt, correct an amount and cancel. Try voice with permission off, then on if comfortable | Draft remains editable. Nothing is charged or saved without confirmation |
| 6 | Opt into a daily reminder. Lock the screen, reopen and check today's habit. Review an invite before sharing | One reminder at the selected time. Invite contains no amounts |
| 7 | Check the weekly chart, compare the same weekdays and review the reports | Totals agree with the recorded dates. Missing entries stay distinguishable from confirmed zero days |

For a problem, record the version, Android version, language, screen, action, expected result, actual result and whether it repeats. Use a short private description, without names, phone numbers, codes, raw SMS or account details. Report any unexpected financial write or wrong-account data immediately and stop using that account for the test.
