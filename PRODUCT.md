# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

B2B product marketers (and founders acting as PMM) who own a website's positioning and need to know why deals stall before sales tells them. Usually ahead of a launch, a repositioning or a pricing-page rewrite.

## Product Purpose

Foil puts your website in front of a simulated B2B buying committee of AI agents (economic buyer, technical evaluator, champion, procurement, security & legal). Each agent reads a frozen copy of competing vendors' pages and judges every requirement it owns, quoting the page. Code verifies every quote and code decides the deal. Findings are repeated until statistically clear. Then the user edits one paragraph and measures whether the committee moves. Success: the user knows which stakeholder blocks the deal, on which requirement, and which sentence changes their mind, with a number they can defend.

## Positioning

Deal-level, measured answers instead of "AI visibility" mention counts. Synthetic buyers are known to be too agreeable; Foil makes "no decision" a candidate, verifies every quote by exact string match, decides by code, and reports Wilson intervals, two-proportion tests and a placebo check. The judge is scored against a PMM answer key (87% agreement, κ 0.73).

## Operating Context

- Primary flow (v2, leads): deal brief → vendor pages snapshot → committee runs → readout (who blocks, on what, quotes) → edit one paragraph → A/B the committee.
- Secondary feature (v1, kept): positioning spar, where five buyer-side personas challenge a positioning statement, score its April Dunford components, and propose a rewrite.
- Public results page `/lab`, shared reports `/share/:slug`.

## Capabilities and Constraints

- Vite + React 18 + Tailwind v3 + Zustand. Front end runs in the browser with a sample workspace (Northbeam); experiment back end (`api/`) runs on Vercel functions with free-tier Gemini/Groq and Supabase.
- Real published experiment: Series B in Berlin choosing product analytics (PostHog, Mixpanel, Amplitude). 100% of 20 committees end in no decision on public pages; a warehouse-proof paragraph moved the technical evaluator's block from 80% to 0% (p < 0.001) and committee support from 1.0 to 3.1 of 5; a pricing-proof paragraph backfired (procurement block 70% → 94%, p = 0.05); placebo vendors did not move. Data in `src/data/lab.json`.
- Commercial model: pricing page with plan structure and **placeholder prices**. No customers or testimonials exist.

## Brand Commitments

- Name: Foil. Built by Aviv Braun (avivbraun.com); credit in the footer.
- Own brand, visually unrelated to Goldilocks and Tierly.

## Evidence on Hand

- Real: the lab experiment numbers above, eval table (87% agreement, κ 0.73; quote accuracy Gemini 99% / gpt-oss 89%; self-contradiction 2% / 38%), 47 committee runs, 235 agent calls, $0 spend.
- Edited copy in the experiment is hypothetical and says nothing about the vendors' actual products; must be stated wherever shown.
- Absent, never fabricate: customers, testimonials, logos, prices.

## Product Principles

1. Name the blocker: every readout leads with who blocks and why, quoted.
2. Measured, not vibes: effects come with intervals and a placebo.
3. One edit at a time: the product is a controlled experiment on copy.
4. Honest about limits: a rehearsal, not ground truth.
