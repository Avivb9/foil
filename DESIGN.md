---
name: Foil
description: A rehearsal for the buying committee, told as a match broadcast. Visual world - Match Day.
colors:
  pitch-navy: "#0a1330"     # ember-900: marketing background, app sidebar, match report frame
  stand-navy: "#101c45"     # ember-800: panels, plan cards
  rule-navy: "#22326a"      # ember-600: borders on navy
  steel: "#3a4c86"          # ember-500: outline buttons on navy
  mist: "#c3cbe6"           # ember-200: body text on navy
  broadcast-yellow: "#ffe14d" # canary-300: primary CTA, scores, active nav, "backed" bars
  red-card: "#ff2e5b"       # red-500: live/HT/FT tag, blocked verdicts, red cards
  red-text: "#e0204a"       # red-600 / stamp.red: red text on white
  app-canvas: "#f3f5fb"
typography:
  display: "Barlow Condensed 800, upper case; hero and scoreboard use 900 italic (.broadcast)"
  body: "Barlow 400-700"
---

# Foil: Match Day

Foil replays a sales deal in front of a simulated buying committee. The design tells it like a match broadcast: a
score bug, players who back or block you, commentary, a red card and the coach's play. It turns a dry statistical
result into something a product marketer wants to watch, without changing any number.

## Principles

- **Real score only.** The scoreboard and match report read from `lab.json` through `data/committee.ts`. The Berlin
  sample honestly starts nil-nil (all 20 committees walk away). Never put flattering mock scores on the page.
- **Navy is the pitch, yellow is the ball.** Marketing pages are full navy. Yellow marks what to look at or click.
  Red is reserved for the live tag, blocked verdicts and red cards.
- **Square, skewed, heavy.** No rounded corners. Broadcast tabs are skewed −8°. Headlines are Barlow Condensed upper
  case; the hero and scoreboard use 900 italic.
- **The app stays readable.** Work surfaces keep white cards on a light canvas; the brand lives in the navy sidebar
  with the yellow active tab, the match report block, verdict chips and the pre-match briefing.

## Signature pieces

- `components/match/MatchDay.tsx`: `Scoreboard` (score bug), `HalfToggle` (live pages vs after the edit),
  `MatchReport` (who each player backed, commentary with a red card, coach's play). Used on the landing hero and as
  the first tab of the sample deal.
- `Stamp` is now a skewed verdict chip: Backed (yellow), Blocked (red card), No decision (navy), Signed.
- `RoutingSlip` is presented as the Team sheet.
- The welcome modal is a pre-match briefing; the sidebar guide is "Pre-match".

## Vocabulary

Meeting = one committee run. Player = one committee role (formerly desk). Match report, team sheet, second half (the
edit), VAR (quote verification), replays (repeat runs).

## Accessibility

- White and mist on pitch navy exceed 9:1; navy on broadcast yellow exceeds 13:1. Red-card red is used as a fill
  behind white bold text or as a shape, and `red-600` for red text on white.
- The half toggle is a radiogroup; the scoreboard region is `aria-live="polite"` so the score change is announced.
- The hero auto-plays the second half once, only without reduced motion and only if the visitor has not touched it.
