# Making money without ads (recommendation, 2026-12-05)

The owner wants income from the app **without ads**. Nothing here is built yet. This is the plan and what the
current code already does to make it easy later.

## Recommendation: free core forever + "PseudoIDE Pro" + school licences

**Always free:** writing, running, errors, examples, syntax guide, saving programs. That's what gets 5-star reviews,
word of mouth between classmates and teachers recommending it. Never put it behind a paywall.

| Idea | What's paid | Pros | Cons |
| --- | --- | --- | --- |
| **1. Pro subscription (recommended first)** | The AI features: buddy answers beyond a small free daily quota, practice questions, exam mode with AI marking against mark schemes, "explain my error". Plus nice extras: rare themes/buddies, cloud sync of programs across devices. | AI is the one thing that costs us money per use (Gemini), so charging for heavy use is fair and easy to explain. Recurring income. Exam season gives a natural reason to upgrade. | Students often don't have cards: needs local pricing (Play supports PKR etc.) and cheap plans (monthly + "exam season" 3-month). Subscriptions need a support process. |
| **2. School / class licences** | Teacher features at scale: classes over a free size limit (e.g. 1 class / 30 students free), task library, class analytics, exporting marks, Pro for every student in the class. Sold to the school per year. | One sale = many users. Schools pay invoices, not card-less students. Strongest long-term income. | Slow sales cycle; needs invoices and a contact process. **Play rule:** if bought outside the app (website/invoice), the app may unlock it but must not link to or advertise the outside purchase. |
| **3. Exam-prep packs (one-time purchase)** | Topic packs of *original* Paper 2-style questions with tests and mark schemes (never copied Cambridge papers). | Simple "buy once" for students and parents; good in exam season. | Needs a steady supply of good original questions; smaller income. |
| 4. Supporter tip ("buy the developer a chai") | Nothing, just thanks (maybe a badge). | Zero friction, feels kind. | Very small income. |

Suggested order: launch free → add Pro (AI quota) once there are a few thousand active users → pilot school licences
with 2–3 teachers who already use the classroom feature.

## How to build it when the time comes

- Use **RevenueCat** (`react-native-purchases`) for in-app purchases on Play and the App Store: it handles receipts,
  renewals and refunds, and tells our server who has Pro. Use the Supabase user id as RevenueCat's app user id.
  It needs a development build (not Expo Go); the app already needs one for Sentry.
- Store entitlements server-side (a new migration, e.g. `entitlements(user_id, plan, source, expires_at)`), so the
  website and the app agree on who has Pro, and school licences (bought outside the stores) work the same way.
- Meter AI on the server, per **account** (today `api/buddy.js` limits by IP address). Free accounts get N answers a
  day, Pro gets more. Then the paywall is a server rule, not something a modified app can skip.
- Digital features bought in the Android app **must** use Google Play Billing. Update `privacy.html` and
  `docs/DATA-SAFETY.md` (purchase history) when purchases are added.

## Choices made now that keep this easy

- One account system (Supabase) shared by the website and the app: Pro can follow the user everywhere.
- AI stays behind our server (`/api/buddy`), never called directly from the app, so it can be metered and gated.
- The app has no ads and no ad SDKs: the Play "Contains ads: No" answer stays true and the store listing can say "No ads".
- `expo-updates`, crash reporting and the move to development builds are already done, which RevenueCat also needs.
- Content is original (examples, guide); exam packs must stay original too (Cambridge papers are copyrighted).
