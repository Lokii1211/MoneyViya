# Viya web launch • 30 December 2026

## Who the first release serves

Start with people paid monthly who know their balance but are unsure how much is available until payday. The first useful result is a daily amount. The second is seeing what remains after today's first purchase. Keep the calculator open without signup. Show the seven-day history once people record expenses.

## Distribution experiments

| Window | Audience and copy | Destination | Decision |
| --- | --- | --- | --- |
| Days 1–7 | Tamil-speaking first-job earners. “Salary vara innum 10 naal. ₹6,000 balance. Bills ₹1,500, savings ₹1,000 eduthu vecha, daily evlo spend pannalaam? ₹350. Unga amount pottu paarunga.” | [Calculator](https://heyviya.vercel.app/daily-budget-calculator.html?utm_source=tamil_demo&utm_medium=organic) | Look for a calculator visit followed by registration and a first expense. |
| Days 8–14 | Students sharing a daily limit. “Lunch ₹180. Bus ₹35. Tea ₹20. How much of ₹500 is left? Try the three taps.” | [Sample day](https://heyviya.vercel.app/?utm_source=student_demo&utm_medium=organic#demo) | Compare first entries against the calculator cohort once attribution is available. |
| Days 15–30 | Existing users. “How many days did you log last week? Check Home, then export a month from Money.” | [Tracker](https://heyviya.vercel.app/?utm_source=weekly_demo&utm_medium=organic) | Prioritize repeat use before paid traffic. |

Use owned Viya channels and communities that permit product demos. Film the public example with sample data only. Let people choose to share the calculator themselves. Never solicit screenshots of real balances or bank texts. The campaign links label traffic for analysis. They do not establish conversions. Search indexing, social reach and sales are separate outcomes.

## Measuring value

Run [the aggregate query](activation.sql) in a trusted database session. Count an account as activated if it logs an expense within 24 hours of signup. A return means another expense from day 7 to before day 14. Include only fully observed cohorts when calculating week-two retention. Activity counts recorded purchases, not visits or unique verified people. Exclude QA and staff accounts before sharing results. Avoid reporting percentages from tiny samples.

Proposed decision rule for the first 30 new non-test accounts: aim for 15 first expenses within 24 hours. Once 15 activated accounts have two weeks of history, look for at least five returning in week two. If activation is lower, test a one-field expense form. If returns are lower, interview volunteers about missed days and try an optional weekly reminder. Do not start paid acquisition until both signals improve.

## Monetization

Keep manual entry, budget history, CSV, goals and the calculator free. Settings → Plans and pricing tests interest in ₹149/month for recurring-payment detection, customized reports and a weekly review. A free preview compares two seven-day windows and shows repeated amounts by category. A survey stores one current preference per account, replaceable by the user. Treat it as interest only. Validate the proposed features with repeat users. At ten paying customers the hypothetical gross is ₹1,490/month before tax, refunds, processing, infrastructure, AI and support. No payment collection is enabled. A paid release needs a checkout provider, verified payment notifications, cancellation, refunds and entitlement tests.

## Release checklist and next builds

- Confirm that production readiness succeeds and preview deployments have independent configuration. Check registration, re-login, expenses, monthly totals, previous months, CSV and session retirement on an isolated account.
- Compare the daily sum and monthly total to a known fixture crossing midnight IST. Keep exact decimal amounts. Check retrying the same save and recording two intentional purchases.
- Prioritize verified recovery and rate limits, explicit opt-in for shared data, and on-device testing of the opt-in Android reminder. Test on actual Android and iOS devices before promoting native features.
- Verify live AI provider availability, timeouts, category mistakes and ambiguous messages with synthetic entries. Do not use financial records in public diagnostics. Independent security review, performance tests under load and backup restoration drills remain separate release work.
- A rollback must retain the access controls and use a compatible server build. Never reopen public table access to restore an old client.

## Android pilot

The entry point is [the voluntary tester list](https://heyviya.vercel.app/android-beta). People can remove their email on the same page. Check consent again immediately before inviting them through Play. Do not add addresses to a marketing list. Count actual opt-ins in Play Console separately.

**Tamil pilot copy**

“Tea ₹20, bus ₹35. Rendum log pannunga. Selavu illaadha naal ₹0 tap pannunga. Oru vaaram kazhichu endha naal enna spend panneenga-nu paarunga. Viya Android test-ku join panna [inga register pannunga](https://heyviya.vercel.app/android-beta?utm_source=tamil_pilot&utm_medium=organic).”

**English pilot copy**

“Did you spend nothing yesterday or forget to log it? Viya shows the difference. Check off seven days, compare two weeks, and tell us where you got stuck. [Join the Android tester list](https://heyviya.vercel.app/android-beta?utm_source=english_pilot&utm_medium=organic).”

Recruit 20 volunteers as a buffer. Ask which step was unclear after day one and whether they came back on day seven. Use voluntary feedback only. Test whether people remember small purchases better with the opt-in reminder. Look for repeat usage before promoting Plus. A useful outcome is three recorded days in the first week. Survey the price after the second week. Count agreement separately from real purchases.

## Release gates

1. Download the Viya-Android artifact for the intended GitHub commit. Verify its digest and SHA256SUMS. The debug APK is for isolated QA only. It uses production APIs. The unsigned bundle requires the existing upload key. Keep credentials outside git and verify the certificate against Play Console. Check package com.viyanexus.viya and version code 50300 against prior releases.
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
