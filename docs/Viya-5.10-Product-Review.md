# Viya 5.10 · Product review, design brief and release checklist

1 January 2027 • Review of 5.9.0 • Web production and Android closed pilot

## Product decision

A salary earner on a bus should be able to record ₹35, see the daily balance, and find out why transport costs went up. A student should see a habit check-in first if that is their priority. Both should be able to explain each number. Test this daily routine before adding another bank connector, subscription tier or social feed.

The current product combines a daily ledger, personal routines, a coach and social challenges. Its strength is a short path from a question to an entry or goal. Too many entry points, inconsistent colour meanings and reports with different coverage can undermine that strength. The next release prioritizes the authenticated experience. Retain the public calculator, seven-day invitation and animated demo as the acquisition path.

## Journey and system audit

We inspected all 48 route declarations, their page inventory and dependencies, the shared shell and styles, data access patterns, deployment configuration and existing tests. Findings below distinguish code observations from test work still required. This is a source review, not a claim that every device and provider was exercised.

| Stage and surfaces | Flow or strength | Risk or gap | Response |
|---|---|---|---|
| Discovery, Android beta, privacy, terms, help and deletion information | Public landing, calculator and sample challenge lead into registration | A broken or mistyped URL can leave a blank screen. Play distribution is pending | Add a recovery page. Keep beta status separate from a public store claim |
| Authentication, onboarding and settings | Phone sign-in, session validation, onboarding and first entry | Repeated appearance state and a separate settings switch disagree. Returning users can see a wrong theme before first paint | Centralize preferences. Test existing light/dark choices, device changes and reload |
| Home, notifications and search | Account dashboard supplies recent entries, habits, bills and daily totals | First purchase is buried under many cards. Some nav paths default to a Home marker. Budget and Settings shortcuts lead elsewhere. Search requests can return out of order | Put four chosen actions near the top. Correct route families and shortcut routing. Prevent stale results |
| Money, budgets, goals, bills and subscriptions | Entry review, receipt/SMS drafts, named recurring charge suggestions and guarded goal updates | Screens can disagree on totals. Repeated imports from different devices can race | Preserve explicit saves. Exercise entry and renewal journeys. Cross-device concurrency remains a separate test |
| Reports, review, insights, projections and daily brief | Full ledger windows and integer paise are already available in the data layer | Insights and Predictions each read up to 300 rows and use local or UTC month cutoffs. Different month lengths distort comparisons | Use one paginated India-time model. Compare equal elapsed days. Label assumptions and partial histories. Keep bills separate |
| Wealth, portfolio, lending, splits and bank connection | Records assets, goals, debt and shared costs | Net worth depends on the recorded scope. A connected account is optional. A manual update can be mistaken for a settled bank payment | Keep explicit labels. Reconcile balances and check shared-debt scenarios before expanding integrations |
| Chat, email, documents and voice | Local reports and drafts, scoped retrieval and provider fallbacks | Compact widths leave insufficient writing space. Keyboard, attachment and shortcut states compete. Live AI and OCR quality vary | Rework the composer, active navigation and scrolling. Test one and multiple lines and cancellation. Real microphone and receipt accuracy remain pilot gates |
| Habits, health, sleep, meals, journal, medicine, calendar and reminders | Daily routines and optional Android check-in | Dense controls, long labels and inconsistent accents. Calendar exports and device notifications have different delivery paths | Shared contrast, touch and motion rules. Verify device permissions, locked-screen delivery and reboot separately |
| Friends, family, invitations, community, rewards, leaderboard and challenges | Opt-in connections and private challenge sharing | Visibility and permissions can be misunderstood. Leaderboard redirects to community. Rewards has limited discovery | Keep personal values out of invitations. Test joining, refusal and revocation with separate identities before new sharing |
| Plans, profile, account deletion and sign-out | Plan interest and test billing, profile updates, controlled account deletion | Survey interest cannot represent paid conversion. Local preferences and financial state have different lifetimes | Persist only presentation settings and shortcut IDs in the new preferences. Keep checkout out of this release. Test sign-out and recovery separately |
| Delivery and operations | React, router, Zustand and Capacitor use the Python API, scoped Supabase storage and a dashboard query. Vercel serves web. GitHub builds Android | Optional staging, unresolved lint findings, hosted quotas and a time-limited upload-key block. Static caching can mask regressions | Validate build, responsive journeys, data calculations, theme persistence, Android launch and signing. Record open risks and compare the app source tree across releases |

## Competitor review after the baseline audit

Official product descriptions, reviewed 1 January 2027. These are reference capabilities. The trade-offs are product judgments rather than measured market outcomes.

| Reference | Useful strength | Trade-off | Viya response |
|---|---|---|---|
| [Monarch dashboard](https://help.monarch.com/hc/en-us/articles/360058127551-Customizing-Your-Dashboard) | Select and reorder widgets | A full layout editor can slow setup | Ship sensible defaults and a four-action picker, with a reset |
| [YNAB spending trends](https://support.ynab.com/en_us/spending-trends-H1inlhzAc) and [breakdown](https://support.ynab.com/en_us/spending-breakdown-H1H7YxmD0) | Analyze categories and their shares | A partial month versus a full month can mislead | List comparison dates, category changes and a transparent estimate |
| [Rocket Money watchlist](https://help.rocketmoney.com/en/articles/13704685-track-the-spending-that-matters-most-with-a-watchlist) | Focus on selected spending | A metric without a next action adds work | Put Insights one tap away and link to budget or entries |
| [axio](https://www.axio.co.in/blogs/managing-money-with-axio) | Category limits and daily tracking from SMS | Permission-dependent capture cannot cover every purchase | Keep manual review, local questions and explicit imports available |
| [Monarch demo mode](https://help.monarch.com/hc/en-us/articles/46153716425876-Demo-Mode) | Show features without revealing personal data | Demo entries and real records must remain isolated | Keep the sample day outside the private ledger. Defer in-app demo switching |

## Design direction

Use a warm, low-glare background, clear ink text and a single selectable accent for interactive controls. Forest is the default. Ocean and Plum provide alternatives. Pair each with Light, Dark or Device mode. Keep expenses, warnings and income meanings stable across accents. Use shape and labels as well as colour. Preserve saved preferences. Group daily actions into aligned tiles, use translucent navigation with a solid fallback and retain the dimensional coin and moving headline with reduced-motion support.

At phone sizes, prioritize the amount, one-tap actions and a compact composer. On desktop, give navigation and content separate space. Use the same typography, focus, touch areas, edges and spacing on the shared shell. Keep financial values legible when Indian digit grouping, translated labels or zoom take extra space.

## Sequenced implementation and acceptance checklist

| Priority | Work | Evidence required |
|---|---|---|
| P0 | Correct report coverage and projections | More than 300 transactions, IST midnight, leap year, January rollover, same-day comparisons, no income, sparse data and failed fetch |
| P0 | Unify theme application and repair missing colour definitions | Existing theme restored, device changes followed, manual override persists, accents change several screens, dark fields and focused buttons remain readable |
| P0 | Fix routing and daily controls | Budget opens Budget, Settings opens Settings, unknown URLs offer a way back, active section matches the route and chat never highlights Home in error |
| P1 | Personalize Home | Pick four distinct destinations, cancel without changing them, save, reload and reset. Keep other tools reachable |
| P1 | Update chat and shared page layout | No clipped nav, text area or top actions at 320 and 390 CSS pixels. Verify tablet and desktop. Check long Tamil labels and reduced motion |
| P1 | Verify delivery | Unit tests, production build, synthetic browser workflows, Android 15 launch, release signature, deployed web version and one closed-test retry for the latest verified bundle |
| Pilot | Confirm product value | Ask testers to log a bus fare, find remaining budget, compare a category and change their shortcuts. Record issue, build, device and repro steps without private data |
| Later | Rollout and monetization | Review static analysis and recovery, test live provider quality, accessibility, hosted capacity and subscription lifecycle. Require store acceptance before announcing availability |

## Decisions after launch

Track first entry or confirmed no-spend day within 24 hours, eligible D1 and D7 return, days logged and voluntary invite joins by acquisition route. Use [growth.sql](growth.sql) for supported cohort counts. Interview at least five testers about finding features and trusting totals. The pilot target is four of five completing the daily tasks without help. A small pilot cannot prove mass adoption or paid conversion. Never treat a vote as a purchase.

Stop promotion for a reproducible wrong-account display, incorrect write, wrong total or startup crash. Restore the previous verified web deployment, halt a faulty Android rollout and prepare a higher version code. Do not modify production financial records for QA. Use the [prior checklist](Viya-5.9-Checklist.md) for physical-device and public-release gates.
