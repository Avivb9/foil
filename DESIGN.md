---
name: Foil
description: A page-testing tool for B2B marketers. A light football accent in the visuals, plain words everywhere.
colors:
  navy: "#0a1330"        # ember-900: marketing background, app sidebar, headings
  navy-panel: "#101c45"  # ember-800
  rule-navy: "#22326a"   # ember-600: borders on navy
  steel: "#3a4c86"       # ember-500: outline buttons on navy
  mist: "#c3cbe6"        # ember-200: body text on navy
  yellow: "#ffe14d"      # canary-300: the one main action, the active menu item
  red-card: "#ff2e5b"    # red-500: the red card beside "Blocks"
  red-text: "#e0204a"    # red-600: red text on white
  app-canvas: "#f3f5fb"
typography:
  headings: "Barlow Condensed 700-800, sentence case"
  body: "Barlow 400-700, 15-17px in the app, 17-18px on the site"
---

# Foil design

## The rule

The theme lives in the visuals, never in words people need in order to act. Someone who has never watched football
must not notice that anything is missing.

What carries the theme: navy and yellow, the condensed type, one scoreboard on the result page, and a red card that
always sits beside the word "Blocks".

## Principles

- **Answer first.** A result opens with one sentence: who blocks the page and how often. Then the buyer's need, the
  sentence on the page, and what to do next. Statistics come last.
- **One main action per screen.** It is yellow with a navy ring. Everything else is an outline or a link.
- **Sentence case.** No capitals, italics or skew on headings, labels or buttons.
- **Real numbers only.** The example reads from `lab.json` through `data/committee.ts`. Added copy is hypothetical and
  labelled so. Never invent customers, results or activity.
- **Empty means empty.** A new account shows no made-up work. Examples are labelled Example and sit apart.
- **Do not promise.** The site describes only what works today.

## Words

| Say | Not |
|---|---|
| Page test | Deal, match |
| Buyer | Persona, player, desk, committee member |
| Run | Meeting, committee run |
| Need | Requirement |
| Blocks | Red card (as a word) |
| No vendor chosen | No decision, nil-nil |
| Read the pages | Freeze, snapshot |
| Ask the buyers | Kick off, run the committee |
| Before / after the added text | First / second half |
| Positioning check | Spar |
| Part (of your positioning) | Component |
| Example | Sample |

Code keeps some older names (`spar`, `persona`, `deal`, `Stamp`, `RoutingSlip`) because saved data depends on them.

## Main pieces

- `components/result/PageResult.tsx`: the result. Used on the landing page, the example and real tests.
- `components/deals/BriefForm.tsx`: one form for a new page test and for editing it. Rules live in `logic/brief.ts`.
- `components/marketing/Site.tsx`: site header, footer and the two main links.
- `components/ui.tsx`: buttons, menu, modal, tabs. `useDialogFocus` keeps the keyboard inside an open dialog and
  returns it afterwards.

## Accessibility

- Every action works by keyboard. Dialogs and menus close with Escape and give focus back.
- Form errors sit under their field, are linked to it, and focus moves to the first one.
- White and mist on navy exceed 9:1. Navy on yellow exceeds 13:1. Colour never carries meaning alone.
- Motion stops when the visitor asks for reduced motion.
