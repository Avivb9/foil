# Foil launch checklist

The code for accounts, limits, billing, teams and legal pages is in place. These are the steps that need your accounts, money or signature. Do them in order. Everything marked “off” stays off, and the site does not mention it, until you finish its step.

Try any of it first on your own computer, with no keys and no cost: `npm run local -- pay jobs team`.

## 1. Settings on Vercel

| Variable | What it does | Status |
|---|---|---|
| `SAAS_SERVER_SECRET` | Lets the server count runs and update billing in Supabase. At least 32 characters. | Set (production and preview) |
| `GEMINI_API_KEY` | Runs the AI buyers. | Set. Check that it is a paid key (step 2) |
| `GROQ_API_KEY` | Used only when there is no Gemini key. | Set |
| `VITE_AI_PAID` | `on` tells customers that Google does not train on their text. Set it only when that is true. | Off (step 2) |
| `FOIL_AI_BUDGET_USD` | The most Foil may spend on AI in one month, for all customers together, in dollars. | No limit yet (step 2) |
| `VITE_CHARGE` | `on` lets the server hold each plan to its number of page tests, and makes “Delete” remove the copies and runs too. | Off (step 2) |
| `STRIPE_SECRET_KEY` | Checkout and the billing portal. | Not set yet (step 4) |
| `STRIPE_WEBHOOK_SECRET` | Checks that calls to `/api/billing/webhook` come from Stripe. | Not set yet (step 4) |
| `VITE_BACKGROUND_TESTS` | `on` lets tests carry on after the page is closed. | Off (step 6) |
| `RESEND_API_KEY`, `MAIL_FROM` | Sends “your test is done” and team invites. | Not set yet (step 6) |
| `FOIL_TEAMS`, `VITE_TEAMS` | Both `on`: shared workspaces, invites and comments. | Off (step 7) |
| `PUBLIC_URL` | Your real domain, e.g. `https://foil.com`. Used for Stripe return links. | Optional. Falls back to the address of the request |

`SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` default to the shared project and do not need setting.

Redeploy after changing a variable. The ones that start with `VITE_` are built into the page, so they need a new build.

## 2. The AI bill, and the limits that hold it

What it costs, from 195 real calls in the Berlin experiment and [Google’s prices](https://aistudio.google.com/docs/pricing) in December 2026 ($0.30 for a million tokens in, $2.50 for a million out). Thinking was not counted in those calls, so real bills can be higher. From now on Foil counts it.

| | Cost to you | What it sells for |
|---|---|---|
| One run (five buyers, once) | about 2 cents | |
| A full test: the draft and 20 runs | about $0.38 | |
| One free trial, if all 200 runs are used | at most about $3.70 | $0 |
| One month of Solo, if all 200 runs are used | at most about $3.70 | $10 |
| One month of Team, if all 1,000 runs are used | at most about $18.60 | $40 |

1. **Pay for the model.** In Google Cloud, turn on billing for the project that owns the Gemini key. Until then Google may use customers’ text to improve its products, and [Google’s terms](https://aistudio.google.com/docs/terms) do not let you serve people in the EEA, Switzerland or the UK. In November 2026 this key was still on the free service. When billing is on, set `VITE_AI_PAID=on`. The privacy page and the notes next to the forms then change by themselves.
2. **Add an alert in Google Cloud too** (Billing → Budgets & alerts). It only sends an email. The limit that stops spending is the next one.
3. **Apply `supabase/foil_charge.sql`.** Read it first, and use a Supabase branch before the live database. It has never run on a real database. It adds two tables and five functions, and changes nothing that exists.
4. **Set the monthly limit**: `FOIL_AI_BUDGET_USD=20` is about 1,000 runs. Each call books the most it could cost before it starts, so calls made at the same moment cannot go past the limit together. When the limit is reached, runs stop, nothing is counted, and customers read why. If the database does not answer, no AI call is made. Do not set this variable before the file is applied, or every run fails.
5. **Set `VITE_CHARGE=on`** and redeploy.

To see how far people get, run this in the Supabase SQL editor. Nobody is tracked for it: apart from a daily count of addresses typed on the home page, it reads what Foil keeps anyway.

```sql
select * from saas.foil_funnel('2027-01-01');
```

## 3. Supabase sign-in emails

Accounts live in the shared Supabase project **event-companion** (schema `saas`).

1. Authentication → URL Configuration → **Redirect URLs**: add `https://<your Foil domain>/auth/callback`, plus a wildcard for your Vercel preview URLs (for example `https://<project>-*.vercel.app/auth/callback`) if you test sign-in on previews.
2. Authentication → SMTP Settings: **turn on custom SMTP** (Resend, Postmark or similar). Supabase’s built-in sender only allows a few emails an hour and is not meant for customers.
3. Authentication → Email Templates: the project is shared by four apps, so keep the confirm and reset emails product-neutral (for example “Confirm your email” with the link), or give each product its own Supabase project later.

## 4. Stripe

1. Activate your Stripe account (identity and bank details).
2. In test mode first, run this from the repo:
   ```
   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs https://<your Foil domain>
   ```
   It creates Solo, its monthly and yearly prices, the customer portal and the webhook, and prints `STRIPE_WEBHOOK_SECRET`. Running it again is safe.
3. Add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` to Vercel (preview first), redeploy, and buy Solo with card `4242 4242 4242 4242`. The billing page should show the plan within a few seconds. Then cancel it under **Manage billing**, and buy again: the second time there must be no free trial.
4. **Turn on emails about failed payments** (Stripe → Settings → Billing → Subscriptions and emails). The terms promise that email, and Stripe is what sends it.
5. Repeat with the live key (`sk_live_...`) for production.

## 5. Legal

1. `src/data/legal.ts`: set `GOVERNING_LAW` to your country or state. Until then the terms say the law of the country where you, the seller, live applies, without naming it.
2. Confirm `hello@avivbraun.com` receives mail; it is the contact on every page.
3. Have a lawyer read `/terms` and `/privacy`. They were written to be plain and accurate about what the product does; they are not legal advice.

## 6. Tests that carry on after the page is closed

Until this is done, the app says “Keep this page open”.

1. Read `supabase/foil_jobs.sql`, then apply it on a Supabase branch first. It has never run on a real database. It adds one table, five functions and one schedule, and changes nothing that exists.
2. On Vercel (preview first), set `VITE_BACKGROUND_TESTS` to `on` and redeploy. Start a full test, close the tab, and open it again after five minutes.
3. For the email, create a [Resend](https://resend.com) account, verify your domain, and set `RESEND_API_KEY` and `MAIL_FROM` (for example `Foil <tests@foil.com>`). Without them the app does not promise an email.
4. Apply the same file to the live database, then set the variables for production.

## 7. Teams

Until this is done, the pricing page says Team comes later and nobody can buy it.

1. Finish the email part of step 6, so invites arrive. Without it, the person who invites gets a link to send.
2. Read `supabase/foil_teams.sql`, and apply it on a Supabase branch first. It has never run on a real database. It adds five tables and their functions, and changes nothing that exists.
3. On Vercel (preview first), set `FOIL_TEAMS` and `VITE_TEAMS` to `on` and redeploy. Invite a second address of yours, share a test, and change the same line in both windows.
4. Add Team to Stripe: run the command from step 4 again with `--team` at the end.
5. Do the same for production.

## 8. One check with the real model

`npm run local` checks the product with stand-ins. Before you tell people about Foil, test one of your own pages with the real model: draft it, take the quick read, draft an edit and test it, and ask the buyers about one positioning statement. Read whether the answers make sense. That is about 15 runs, or 30 cents.

## Known limits

- Drafted briefs and paragraphs, edit tests, changed buyers, positioning answers and the empty-paragraph check were tried with stand-ins, not yet with the real model (step 8).
- The three files in `supabase/` that are waiting have been read and tested against stand-ins, never run on Postgres.
- A share link cannot be taken back, because the report is inside it. Very long reports make long links, and some mail apps cut those.
- Until step 2 is done, the number of page tests per plan is checked in the browser only, deleting a test leaves its copies on the server, and nothing caps the AI bill for all customers together. Runs per customer are always counted on the server.
- A monthly AI limit of only a few cents stops too early, because each call books its highest price first. A few dollars is enough to not notice this.
- Trials are 14 days with no card. When a trial or a plan ends, the account drops to Free. Results stay readable, and new runs need a plan.
- Three schedules of the old experiment still run in the database: `foil-baseline-groq`, `foil-judge-groq` and `foil-cf-posthog-gemini`. If those experiments are finished, turn them off in Supabase → Integrations → Cron.
