# Foil

**Give Foil a page address. Five AI buyers read it, tell you who would say no, and quote the sentence behind it.**

The five buyers are an economic buyer, a technical evaluator, a champion, procurement, and security & legal. Each reads a saved copy of the vendors' pages and rates every need, quoting the page. Code checks every quote and works out the decision. You repeat the runs, change the page, and compare.

**Live results:** [foil /lab](https://foil-seven.vercel.app/lab) · **Made by** [Aviv Braun](https://avivbraun.com/?utm_source=github&utm_medium=readme&utm_campaign=foil&utm_content=byline)

---

## The headline result

A Series B in Berlin choosing product analytics (PostHog, Mixpanel, Amplitude), with requirements owned by different committee members.

1. **On public pages alone, nobody wins.** 100% of 20 committees end in "no decision". What blocks every vendor is proof of two things: *works with our warehouse* and *predictable pricing*. That's a messaging gap, not a product gap.
2. **One paragraph flipped a stakeholder.** Adding a short warehouse-proof paragraph to PostHog's pricing page took the technical evaluator's block from **80% to 0%** (p < 0.001) and tripled committee support (1.0 → 3.1 of 5).
3. **Another paragraph backfired.** The pricing-proof paragraph made procurement *more* likely to block (70% → 94%, p = 0.05). The deal still stalls on one objection.
4. **The experiment is clean.** Vendors that weren't edited didn't move (placebo check).

Details: [docs/M4-RESULTS.md](docs/M4-RESULTS.md) · [docs/AB-POSTHOG-PROOF.md](docs/AB-POSTHOG-PROOF.md)

## Can you trust it? Evals

| What we measured | Result |
|---|---|
| AI judge vs. a PMM's answer key (30 items) | **87% agreement, κ 0.73** (keyword baseline: 77%, κ 0.37) |
| Same verdict across repeated runs | 90% of items |
| Quotes that exist verbatim on the page | Gemini 99% · gpt-oss-120b 89% |
| Agents contradicting their own verdicts | Gemini 2% · gpt-oss-120b 38% (p < 0.0001) |

Contradictions never change an outcome, because the decision is computed by code from per-requirement verdicts, not from what the model says it prefers.

Details: [docs/JUDGE-EVAL.md](docs/JUDGE-EVAL.md) · [docs/BASELINE-REPORT.md](docs/BASELINE-REPORT.md) · [docs/M2-RESULTS.md](docs/M2-RESULTS.md) · [docs/M3-RESULTS.md](docs/M3-RESULTS.md)

## How it works

```mermaid
flowchart LR
  A[Vendor pages] -->|snapshot + sha256| B[(Frozen snapshot)]
  B --> C[Evidence packs<br/>BM25, per role,<br/>coverage-first]
  C --> D1[Economic buyer]
  C --> D2[Technical evaluator]
  C --> D3[Champion]
  C --> D4[Procurement]
  C --> D5[Security & legal]
  D1 & D2 & D3 & D4 & D5 --> E[Quote check<br/>exact string match]
  E --> F[Committee rule<br/>owners block · roles vote ·<br/>no_decision is a candidate ·<br/>economic-buyer veto]
  F --> G[(Runs)]
  G --> H[Reports<br/>Wilson CIs · two-proportion tests ·<br/>placebo check · judge vs PMM]
```

1. **Freeze.** Every vendor page is captured once with a fingerprint. Every run reads identical text, so an edit is a controlled experiment.
2. **Retrieve.** Per-role evidence packs (BM25, coverage-first): each agent sees the passages relevant to what it owns. Same evidence for every model.
3. **Judge.** Each role agent rates every vendor on every requirement: met, not met or unclear, with a quote.
4. **Verify.** Every quote is string-matched against the full page. A "met" without a real quote is downgraded to "unclear".
5. **Decide.** By code: requirement owners block ("unclear" isn't good enough for the owner), roles vote, "no decision" is a candidate, and the economic buyer can veto. Because the rule is a pure function, stored runs can be re-scored for free when the rule changes. That happened once: v1 let a vendor "win" with 1 of 5 votes.
6. **Measure.** Repeated runs across two model families, Wilson intervals, two-proportion tests, a placebo check and a judge scored against a PMM.

## Engineering notes

- **Drafted briefs.** `POST /api/runs/draft` reads one page, makes one model call (`api/_lib/draft.ts`), and saves the copy the first test reads. It counts as one run, and a failed draft is refunded.
- **Safe page reading.** `api/_lib/snapshot.ts` checks every address and redirect, and refuses private networks. It stops at 12 seconds or 3 MB, and never keeps the text of an error page.
- **Same words, same copy.** Reading an unchanged page again reuses the earlier copy, so its runs still count. Runs also store the brief they answered, so a run counts only while the brief says the same thing.
- **Failed runs cost nothing.** A run is refunded if the provider is busy, runs out of time or leaves out a vendor. The app tries once more, then stops and says why.
- **Small prompts.** Prompts were cut from ~15K to ~3–4K tokens by evidence packs, which also made Groq's 8K tokens/minute limit workable.
- **Unattended experiments.** Supabase `pg_cron` calls a quota-safe batch endpoint every 5 minutes (agents one at a time, at most 2 tries, then back off) until each experiment hits its target. It survives hours of `503 high demand` from free-tier models.
- **Reproducible.** The served model version is recorded per call (aliases drift). Every number in `docs/` is regenerated from `data/` by a script.
- **Locked-down storage.** Working data lives in an isolated Postgres schema, reachable only through secret-checked `SECURITY DEFINER` functions.
- **Tested.** Unit tests: page reading, run refunds, brief matching, sign-in merging, quote verification, retrieval coverage, committee rules, statistics (including a textbook κ case) and page variants.

## The app

| Route | What it is |
|---|---|
| `/` | Landing page: a form for your page address and a real example result |
| `/pricing` | Plans with a monthly/yearly toggle. Proposed launch prices and the 14-day trial live in `src/data/pricing.ts` (`TRIAL_DAYS`; set `SHOW_PLACEHOLDER_NOTICE` to label prices as provisional). Paid-plan buttons link to `/start?plan=<id>` |
| `/tour` | Product tour. Copy lives in `src/data/intro.ts` |
| `/start` | Sign-up; reads `?plan=` and shows the chosen trial, then a short welcome and a four-step Get started list |
| `/deals`, `/deals/berlin` | Page tests, and the example (result, added text, evidence, brief). All numbers come from `src/data/lab.json` |
| `/deals/new`, `/deals/:id`, `/deals/:id/edit` | Paste an address (or `?write=1` to write the brief by hand), check the drafted brief, take a quick read of 3 runs, run the full test of 20, edit the brief |
| `/positioning`, `/buyers`, `/reports` | Positioning checks, the buyers who read them, and reports. `/spars` and `/personas` redirect here |
| `/help`, `/about`, `/changelog` | Help, who makes Foil, what changed (`src/pages/Info.tsx`) |
| `/lab` | The public experiment write-up |

Design system: [`DESIGN.md`](DESIGN.md). Product context: [`PRODUCT.md`](PRODUCT.md).

## Repo layout

```
api/_lib/      agents, providers, evidence packs, citations, committee, stats, variants
api/dev/       experiment endpoints (disabled in production)
data/          exported runs and the PMM answer key
docs/          spec, milestone results, generated reports
scripts/       report generators (re-run to reproduce every number)
src/pages/Lab  the public results page
tests/         unit tests
```

## Reproduce the numbers

```bash
npm install
npm test
npx tsx scripts/report.ts data/baseline-v1.json docs/BASELINE-REPORT.md
npx tsx scripts/judge-report.ts data/judge-eval-v1.json docs/JUDGE-EVAL.md
npx tsx scripts/ab-report.ts data/ab-posthog-proof-v1.json docs/AB-POSTHOG-PROOF.md
npx tsx scripts/build-lab-data.ts
```

## Limits

- Not a prediction. Real buyers also read reviews, ask peers and talk to sales.
- One deal, three vendors, two pages each. Agents read text excerpts, not full sites.
- Free-tier models, about 20 runs per condition: only large effects reach significance.
- The edited copy in the experiment is hypothetical and says nothing about the vendors' actual products.
