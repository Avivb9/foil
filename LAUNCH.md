# Foil launch checklist

The code for accounts, billing, legal pages and the paid feature is in place. These are the steps that need your accounts, money or signature. Do them in order.

## 1. Server settings on Vercel

| Variable | What it does | Status |
|---|---|---|
| `SAAS_SERVER_SECRET` | Lets the server meter usage and update billing in Supabase. | Set (production and preview) |
| `GEMINI_API_KEY` | Runs the AI buyers. | Set |
| `GROQ_API_KEY` | Fallback model provider. | Set |
| `STRIPE_SECRET_KEY` | Checkout and the billing portal. | Not set yet (step 3) |
| `STRIPE_WEBHOOK_SECRET` | Verifies Stripe’s calls to `/api/billing/webhook`. | Not set yet (step 3) |
| `RESEND_API_KEY`, `MAIL_FROM` | Sends “your test is done” when the page was closed. | Not set yet (step 5) |
| `VITE_BACKGROUND_TESTS` | `on` lets tests carry on after the page is closed. Set it only after step 5. | Not set yet (step 5) |
| `PUBLIC_URL` | Your real domain, e.g. `https://foil.com`. Used for Stripe return links. Optional; falls back to the request’s host. | Optional |

`SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` default to the shared project and do not need setting.

Redeploy after changing variables.

## 2. Supabase sign-in emails (you)

Accounts live in the shared Supabase project **event-companion** (schema `saas`).

1. Authentication → URL Configuration → **Redirect URLs**: add `https://<your Foil domain>/auth/callback`, plus a wildcard for your Vercel preview URLs (for example `https://<project>-*.vercel.app/auth/callback`) if you test sign-in on previews.
2. Authentication → SMTP Settings: **turn on custom SMTP** (Resend, Postmark or similar). Supabase’s built-in sender only allows a few emails an hour and is not meant for customers.
3. Authentication → Email Templates: the project is shared by four apps, so keep the confirm and reset emails product-neutral (for example “Confirm your email” with the link), or give each product its own Supabase project later.

## 3. Stripe (you)

1. Activate your Stripe account (identity and bank details).
2. In test mode first, run from this repo:
   ```
   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs https://<your Foil domain>
   ```
   It creates the product, the monthly and yearly prices, the customer portal and the webhook, and prints `STRIPE_WEBHOOK_SECRET`. Running it again is safe.
3. Add `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` to Vercel (preview first), redeploy, and buy a plan with card `4242 4242 4242 4242`. The account page should show the plan within a few seconds.
4. Repeat with the live key (`sk_live_...`) for production.

## 4. Legal (you)

1. `src/data/legal.ts`: set `GOVERNING_LAW` to your country or state. Until then the terms say the law of the country where you, the seller, live applies, without naming it.
2. Confirm `hello@avivbraun.com` receives mail; it is the contact on every page.
3. Have a lawyer read `/terms` and `/privacy`. They were written to be plain and accurate about what the product does; they are not legal advice.

## 5. Tests that carry on after the page is closed

Everything else works without this step. Until it is done, the app says “Keep this page open”.

1. Read `supabase/foil_jobs.sql`, then apply it on a Supabase branch first. It has never run on a real database. It adds one table, five functions and one schedule, and changes nothing that exists.
2. On Vercel (preview first), set `VITE_BACKGROUND_TESTS` to `on` and redeploy. Start a full test, close the tab, and open it again after five minutes.
3. For the email, create a [Resend](https://resend.com) account, verify your domain, and set `RESEND_API_KEY` and `MAIL_FROM` (for example `Foil <tests@foil.com>`). Without them the app does not promise an email.
4. Apply the same file to the live database, then set the variables for production.

## 6. One check with the real model

`npm run local` checks the product with stand-ins. Before you tell people about edit testing, test one edit on your own page with the real model: draft it, test it, and read whether the answer makes sense. That costs about 7 runs.

## Known limits

- Edit testing, drafted paragraphs, changed buyers, positioning answers and the empty-paragraph check were tried with stand-ins, not yet with the real model (step 6).
- A share link cannot be taken back, because the report is inside it. Very long reports make long links, and some mail apps cut those.
- Team seats: billed per seat, but shared workspaces are not built yet.
- The page-test limit per plan is checked in the browser, not on the server. Runs are metered on the server.
- Trials are 14 days with no card. When a trial ends, the account drops to the free plan.
