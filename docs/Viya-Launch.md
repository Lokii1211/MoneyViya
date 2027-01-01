# Viya web launch • 31 December 2026

## Who the first release serves

Start with people paid monthly who know their balance but are unsure how much is available until payday. The first useful result is a daily amount. The second is seeing what remains after today's first purchase. Keep the calculator open without signup. Show the seven-day history once people record expenses.

## Distribution experiments

| Window | Audience and copy | Destination | Decision |
| --- | --- | --- | --- |
| Days 1–7 | Tamil-speaking first-job earners. “Salary vara innum 10 naal. ₹6,000 balance. Bills ₹1,500, savings ₹1,000 eduthu vecha, daily evlo spend pannalaam? ₹350. Unga amount pottu paarunga.” | [Calculator](https://heyviya.vercel.app/daily-budget-calculator.html?utm_source=tamil_demo&utm_medium=organic) | Look for a calculator visit followed by registration and a first expense. |
| Days 8–14 | Students sharing a daily limit. “Lunch ₹180. Bus ₹35. Tea ₹20. How much of ₹500 is left? Try the three taps.” | [Sample day](https://heyviya.vercel.app/?utm_source=student_demo&utm_medium=organic#demo) | Compare same-day check-ins per signup with the calculator group. |
| Days 15–30 | Friends. “Seven evenings. One check-in a day. Share the challenge and keep your amounts private.” | [Seven-day challenge](https://heyviya.vercel.app/seven-day-challenge.html) | Compare first-week habits for challenge and friend invite registrations. |

Use owned Viya channels and communities that permit product demos. Film the public example with sample data only. Let people choose to share the calculator themselves. Never solicit screenshots of real balances or bank texts. Only approved registration paths are stored. Calculator registrations are grouped as `calculator` across campaigns. Shared challenge signups use `friend_challenge`. These labels identify the signup route and cannot establish which individual sent an invitation or whether a campaign caused a signup. Search indexing, social reach and sales are separate outcomes.

## Seven-day invitation

[Download the 1080 × 1350 launch poster](Viya-Challenge.png). The QR opens the public challenge. Use this caption on Viya-owned social accounts.

> Kaalaila ₹500. Lunch ₹180, bus ₹35, tea ₹20. Ippo evlo irukku? ₹265. Indha week oru chinna challenge. Daily oru selavu log pannunga. Selavu illaadha naal ₹0 mark pannunga. Friends kooda try pannalaam. Unga balance ungalukku mattum. https://heyviya.vercel.app/seven-day-challenge.html

Use the link in the post as well as the image so people on the same phone can join. Compare first-day check-ins and first-week returns using the challenge signup path. The link does not attribute a particular social post.

## Measuring value

The 30-day stretch goal is 100,000 new accounts, averaging about 3,334 per day. A 10% paid conversion rate would require 10,000 distinct paying accounts. For each signup cohort count verified first payments within 30 days, exclude refunded purchases, trials, staff and QA, then divide by eligible new accounts. Wait for the observation window to close. No paid conversion metric is available until billing is live.

Run these queries in a trusted database session. Exclude staff and QA before sharing aggregate results. Deleted accounts drop out of these reports. Keep small cohorts private.

- [Activation](activation.sql) measures a first expense within 24 hours, then another expense from day 7 up to day 14 among activated accounts with a full observation window. For a new pilot, restrict the cohort to signup times within the pilot.
- [Daily use by signup path](growth.sql) counts an expense or a confirmed zero-spend day once per India calendar day. Divide returned_d1 by d1_eligible, returned_d7 by d7_eligible, and tracked_three by full_week. Sum counts across groups first. A zero denominator means the sample is still pending. Same-day activity differs from a first expense within 24 hours.
- Record current Plus survey responses and Android tester consent separately. Compare the share of registrations with three active days per first week before expanding a channel. The survey can change over time and measures intent only.

For the first 30 new accounts aim for 15 first expenses within 24 hours. Once 15 activated accounts have two weeks of history, look for at least five returning in week two. If activation is lower, test a one-field expense form. If returns are lower, ask volunteers about missed days and test an optional weekly reminder. Keep acquisition organic until both signals improve.

## Monetization

Keep manual entry, budget history, CSV, goals and the calculator free. Settings → Plans and pricing tests interest in ₹149/month for recurring-payment detection, customized reports and a weekly review. A free preview compares two seven-day windows and shows repeated amounts by category. A survey stores one current preference per account, replaceable by the user. Treat it as interest only. Validate the proposed features with repeat users. At ten paying customers the hypothetical gross is ₹1,490/month before tax, refunds, processing, infrastructure, AI and support. No payment collection is enabled. A paid release needs a checkout provider, verified payment notifications, cancellation, refunds and entitlement tests.

### Viya Plus test-mode adapter

[The isolated billing tool](../tools/plus_sandbox.py) uses Razorpay test keys only. It cannot charge a live card, grant production access or change a Viya account. Its proposed test plan is ₹149 per month for 12 cycles. The web app continues to offer a free preview. The test plan and provider are provisional.

Use Python 3.11 with frontend/requirements.txt installed. Put RZP_TEST_KEY_ID, RZP_TEST_KEY_SECRET, RZP_TEST_PLAN_ID and a separate RZP_TEST_WEBHOOK_SECRET in a local secret manager. Keep them outside git, issue trackers, test recordings and chat. Run from the repository root in a private terminal.

```sh
python3 tests/test_plus_sandbox.py
python3 tools/plus_sandbox.py plan
RUN_ID="qa-$(openssl rand -hex 8)"
python3 tools/plus_sandbox.py create --run "$RUN_ID"
python3 tools/plus_sandbox.py status --run "$RUN_ID"
```

Use only synthetic details in hosted test checkout. Preserve the original run ID. If creation times out, inspect the test dashboard and reconcile the attempt instead of issuing another one. Inspect the test webhook with a private receiver. Pass the original X-Razorpay-Signature header through RZP_TEST_SIGNATURE and the exact raw bytes on stdin to the receipt command. The local database stores only test attempt, plan, subscription and payment references with expiry.

```sh
python3 tools/plus_sandbox.py receipt < "$RAW_TEST_EVENT_PATH"
python3 tools/plus_sandbox.py status --run "$RUN_ID"
python3 tools/plus_sandbox.py cancel --run "$RUN_ID"
```

Run the refund and cancellation cases separately. [Subscription integration](https://razorpay.com/docs/payments/subscriptions/integration-guide/) and [webhook validation](https://razorpay.com/docs/webhooks/validate-test/) describe the provider flow. Offline fixtures exercise API responses only. Before collecting money, validate a real provider sandbox, agree on merchant terms and pricing, bind subscriptions to signed-in accounts on the server, support customer cancellation and refunds, and review store billing separately.

## Release checklist and next builds

- Confirm that production readiness succeeds and preview deployments have independent configuration. Check registration, re-login, expenses, monthly totals, previous months, CSV and session retirement on an isolated account.
- Compare the daily sum and monthly total to a known fixture crossing midnight IST. Keep exact decimal amounts. Check retrying the same save and recording two intentional purchases.
- Prioritize verified recovery and rate limits, explicit opt-in for shared data, and on-device testing of the opt-in Android reminder. Test on actual Android and iOS devices before promoting native features.
- Verify live AI provider availability, timeouts, category mistakes and ambiguous messages with synthetic entries. Do not use financial records in public diagnostics. Independent security review and backup restoration drills remain separate release work.
- A rollback must retain the access controls and use a compatible server build. Never reopen public table access to restore an old client.

## Capacity and store rollout

[The isolated dashboard test](https://github.com/Lokii1211/MoneyViya/actions/runs/52932404534) submitted 1,100 reads across 40 workers with 99,000 synthetic transactions. All responses passed, with p95 of 952 ms including queue time. The test runs the Python handler against PostgreSQL through a local adapter. Hosted networking, production quotas, concurrent writes, mobile devices and AI calls need separate tests.

[HTTP replay test](https://github.com/Lokii1211/MoneyViya/actions/runs/52936819678) added real loopback HTTP, 40 handler workers, PostgREST and a 15-connection PostgreSQL pool. The run used a 50-session warmup and then 1,050 simultaneous simulated sessions. Each made a ₹12.35 purchase, retried it and opened Home. The second stage had 3,150 successful responses with p95 1,881 ms including queue time. Database verification found 1,100 purchases totalling ₹13,585 after all 1,100 retries. Production quotas, cold starts and internet latency remain outside this test.

Before scaling, use a staging deployment and disposable database with matching limits. Ramp through 50, 200, 500 and 1,000 concurrent sessions. Mix dashboard reads, ledger writes, retried requests, goals and sign-ins. Verify totals, account isolation and duplicate counts after each stage. Stop for any data mismatch, sustained server errors above 1%, or p95 above two seconds. Review rate limits, database pool pressure and cost per active account at each step. Keep AI traffic in a separate budgeted run.

Android is the first store pilot. For iOS, prepare an Xcode build with its own verified signing identity, test on physical devices, then validate reminders, deletion, privacy disclosures and purchase restoration through TestFlight before submission.

## Android pilot

The entry point is [the voluntary tester list](https://heyviya.vercel.app/android-beta). People can remove their email on the same page. Check consent again immediately before inviting them through Play. Do not add addresses to a marketing list. Count actual opt-ins in Play Console separately.

**Tamil pilot copy**

“Tea ₹20, bus ₹35. Rendum log pannunga. Selavu illaadha naal ₹0 tap pannunga. Oru vaaram kazhichu endha naal enna spend panneenga-nu paarunga. Viya Android test-ku join panna [inga register pannunga](https://heyviya.vercel.app/android-beta?utm_source=tamil_pilot&utm_medium=organic).”

**English pilot copy**

“Did you spend nothing yesterday or forget to log it? Viya shows the difference. Check off seven days, compare two weeks, and tell us where you got stuck. [Join the Android tester list](https://heyviya.vercel.app/android-beta?utm_source=english_pilot&utm_medium=organic).”

Recruit 20 volunteers as a buffer. Ask which step was unclear after day one and whether they came back on day seven. Use voluntary feedback only. Test whether people remember small purchases better with the opt-in reminder. Look for repeat usage before promoting Plus. A useful outcome is three recorded days in the first week. Survey the price after the second week. Count agreement separately from real purchases.

## Renewal review • 5.9.0

[Requirements and competitor analysis](Viya-5.9-PRD.md) · [Test checklist](Viya-5.9-Checklist.md)

Money → Renewals shows the next seven days in India time. Find repeats reads 120 days of logged expenses on demand. Estimates use explicitly tracked subscriptions. Confirm with the provider before paying or cancelling. Marking a cycle paid only advances the due date. Log a payment separately if it is missing from Money.

## Daily and weekly review • 5.8.0

- Daily Brief uses the same India-time ledger totals as Home. Tomorrow displays planned bills, goal pace and reminders, assuming no more goal deposits today. The limit is a spending cap, separate from income and contributions.
- Weekly Report starts Monday IST and compares equivalent elapsed weekdays. A blank day does not confirm zero spending. Review uses the ledger without generating model actions. The monthly report requires reviewing amounts before sharing.
- Try “this month category breakdown”, “today food expense” and “daily brief”. Category answers use ledger tags. Habit dots count real daily check-ins for current habits. The browser reminder file uses local time, omits personal details and must be imported and removed in Calendar separately. Android retains its opt-in daily reminder.
- Test 320 px, a year boundary, missing network, a bill due today and a 31st recurrence in February.

## Money coach

- Today, yesterday, Monday-based weeks and calendar months use the account's IST ledger. Tomorrow shows a spending limit, goal pace and scheduled reminders. It assumes no further savings today.
- Test the composer at 320 and 390 px. Speech uses the selected Indian language when supported. Review before sending. Documents are read-only and excluded from chat history. Bill scans still need confirmation in Expenses.
- Apply supabase/viya_live_connection_pair.sql before release. Only the recipient can accept a pending request. Connections never grant access to personal finances. Rankings based on other accounts have been retired. Split rows are inserted together.
- Historical search fuses full-text and available vector matches. Knowledge retrieval falls back to TF-IDF over public titles, tags and article text when dense retrieval is empty. No vector backfill runs during a chat request. Test with cold indexes before enabling a separate embedding job.


Open Chat and try “Bike ₹60k vaanganum in 6 months, salary ₹30k, expenses ₹22k”. The cost gap is ₹2,000 a month. Eight months fits those inputs. Review the target and dates before saving. The daily instalment uses the days remaining in India, including today, rounded up to the paise. Monthly estimates assume equal instalments, no interest or price changes and that entered costs include other commitments. Prior-month transactions only fill empty inputs when requested.

Try “Saved ₹1,500 for Bike”. Confirm it against the right goal. The balance update uses the previous amount to avoid stale writes. Check “My goals” to see the new daily target. No transfer takes place. “Received ₹30,000 salary” opens an income preview. “Daily read 20 minutes at 7pm” creates a habit after confirmation. Android has one opt-in check-in on this device. On web, opening the calendar file and accepting the event is required. Calendar events are independent of Viya sign-out.

The local planner can ask Groq for missing fields in the latest message. It does not give that extractor tools or send it account history. Do not enter secrets. Check general chat, the account privacy disclosure, reminder opt-in, Android background delivery, cancellation and signing before release.

## Daily use and language checks

Profile → Language opens a list of five choices. Save applies the choice to this device. Verify cancellation, persistence and a return to English. Navigation and frequent actions use the chosen language. Secondary copy can still fall back to English. Chat mirrors the actual request.

Try “Car, land, home, emergency fund and portfolio 25L by year end”. Choose the owner of the amount explicitly. A combined target must be split before saving. Compare the daily amount and the calendar-month instalment, counting the current month. Confirm each goal individually. Correct an earlier mislabelled goal with Goals → Edit goal. Saved contributions stay in place.

Morning — check today’s remaining budget and pick one habit. During the day — log actual purchases or income. Evening — confirm spending or a zero-spend day and record money set aside. Share a voluntary seven-day challenge using the public invite. The shared text excludes account data. Health progress measures logged fields only. The old unverified life score and the local-only streak freeze have been retired.

## Release gates

Use the existing Viya listing for `com.heyviya.app`. Retire any artifacts built for a different package. Resolve the removal in Play Console and check the upload certificate before sending the next closed test for review. Never open a replacement listing to bypass enforcement.


1. Download the Viya-Android artifact for the intended GitHub commit. Verify its digest and SHA256SUMS. The debug APK is for isolated QA only. It uses production APIs. The unsigned bundle requires the existing upload key. Keep credentials outside git and verify the certificate against Play Console. Check package com.heyviya.app and version code 50900 against prior releases.
2. Follow the [listing checklist](../PLAY_STORE_LISTING.md) and [web deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111). Run a small internal test first. Test Android back navigation, small screens, TalkBack, permissions, reminder timing after restart, sign-out cancellation and India midnight rollover.
3. For personal accounts created after 13 November 2023, [Google’s closed test rules](https://support.google.com/googleplay/android-developer/answer/14151465) require at least 12 testers continuously opted in for 14 days before applying for production access. Confirm account-specific eligibility in Console. Record feedback, changes and testing evidence.
4. Confirm [payments policy](https://support.google.com/googleplay/android-developer/answer/9858738) before adding a digital subscription. Test purchase, restore, cancellation, grace period, revocation and refunds. Compare net revenue with provider and support costs.

### Local bundle signing

Use a trusted JDK 21 and Python 3.10 or later. Verify the commit in GitHub Actions. Copy the **artifact ZIP digest** from that run and the **upload key certificate** SHA-256 from Play Console. The Play app signing certificate may differ from the upload key. Never put a keystore or its password in the repository, chat, or a build artifact. Run from the repository root with a destination outside the checkout.

```sh
python3 tools/sign_viya.py "$HOME/Downloads/Viya-Android.zip" \
  --digest "$GITHUB_ARTIFACT_SHA256" --certificate "$PLAY_UPLOAD_SHA256" \
  --keystore "$VIYA_UPLOAD_KEYSTORE" --alias "$VIYA_UPLOAD_ALIAS" \
  --out "$HOME/Downloads/Viya-upload.aab"
```

Enter the password only at the local JDK prompt. The tool checks the ZIP and internal bundle checksum, reads the workflow package metadata, signs a temporary copy, checks the signature and compares the signer fingerprint before writing a new file. It never uploads the output. Verify the package, version and any warnings in the internal testing track before rollout.
