# Viya 5.9 · Release checklist

Prepared 1 January 2027 before implementation. A checked planning item means the requirement has been defined. Attach evidence to the release report for each executed test.

## Planning baseline

- [x] Read the [PRD and competitor review](Viya-5.9-PRD.md). Separate free features, pilot targets and future paid work.
- [x] Inspect metadata for bills, transaction dates, duplicate keys and reminders. Avoid reading customer records.
- [x] Confirm 5.8.0 as the earlier signed build. Restrict Android distribution to closed Alpha.
- [x] Identify incorrect dates, weekly cost calculation, ambiguous monthly defaults and missing draft correction.

## Engineering gates

- [ ] Verify IST midnight, year rollover, leap February, month ends, weekly projections and paid/undated bills.
- [ ] Confirm detection ignores income, generic notes, same-day copies and mismatched amounts. Verify a pattern never triggers a write.
- [ ] Test manual additions, duplicate override and cancellation, editable receipt and SMS drafts, failed reads and stale saves.
- [ ] Verify server account scoping, amount validation, guarded date updates and retry behavior using synthetic fixtures.
- [ ] Verify renewal chat answers without model calls or writes. Check Tamil and English.
- [ ] Run frontend tests, production build, backend checks, dependency audits, responsive Chromium journeys and Android launch. Record warnings separately.
- [ ] Confirm Vercel production commit and signed Android bundle identity. Change the existing retry only after verification.

## Pilot and public release gates

- [ ] Confirm Play upload acceptance, closed release status, tester list and opt-in link before sending invitations.
- [ ] Test on physical Android phones including one low-memory model. Check mic denial, noisy speech, camera rotation, dark receipts, TalkBack, large text, cold start and network loss during save.
- [ ] Verify reminder delivery with screen locked, after reboot and on sign-out. Verify no new notifications without opt-in.
- [ ] With isolated accounts test simultaneous updates, recovery, deletion and consent revocation. Investigate any incorrect totals or exposure immediately.
- [ ] Review remaining static-analysis warnings. Test authorized staging capacity, including writes and quota errors. Do not load test customer accounts.
- [ ] Collect seven-day feedback. Record build, device, reproduction steps and impact without private entries. Check retention denominators before making marketing claims.
- [ ] Verify store disclosures, support and deletion links. Validate payment purchase, cancellation and restoration in a sandbox before charging. Obtain Play production access before a public rollout.
