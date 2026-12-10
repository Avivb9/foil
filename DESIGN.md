---
name: Foil
description: A rehearsal for the buying committee, set as an interoffice routing slip with rubber stamps.
colors:
  form-ink-900: "#182557"
  form-ink-800: "#1c2c6e"
  form-ink-700: "#213588"
  form-ink-600: "#2a42a0"
  form-ink-200: "#bcc7ee"
  form-ink-50: "#eef1fb"
  canary-50: "#fffbe8"
  canary-100: "#fdf4bf"
  canary-400: "#e3c22a"
  stamp-red: "#c4281c"
  stamp-green: "#1b7a3d"
  stamp-violet: "#5a3a9c"
  paper: "#f6f7fa"
  sheet: "#ffffff"
  ink: "#101828"
  ink-2: "#344054"
  muted: "#475467"
typography:
  display:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "clamp(2.5rem, 5vw, 3.5rem)"
    fontWeight: 800
    lineHeight: 1.03
    fontVariation: "'wdth' 112"
  form-title:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    letterSpacing: "0.01em"
    fontVariation: "'wdth' 125"
  body:
    fontFamily: "Archivo Variable, Archivo, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  typed:
    fontFamily: "Courier Prime, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
rounded:
  sheet: "2px"
  control: "3px"
  panel: "5px"
components:
  button-primary:
    backgroundColor: "{colors.form-ink-700}"
    textColor: "{colors.sheet}"
    rounded: "{rounded.control}"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.form-ink-700}"
    rounded: "{rounded.control}"
  slip:
    backgroundColor: "{colors.canary-50}"
    textColor: "{colors.form-ink-800}"
    rounded: "{rounded.sheet}"
---

# Design System: Foil

## Overview

**Creative North Star: "The Routing Slip"**

A deal is a form that travels from desk to desk. Foil's signature object is a canary interoffice routing slip: five numbered desks (security & legal, champion, technical evaluator, procurement, economic buyer), each with a rubber stamp (APPROVED, BLOCKED, NO DECISION). Everything is printed in a single form-ink blue; typed values are in a typewriter face; verdicts are stamped in red, green or violet ink.

The slip appears on the landing hero, in the sample deal and in the welcome memo. When the copy toggle changes, stamps re-thump onto the slip; that is the one authored motion.

**Key Characteristics:**
- One printing ink (form-ink blue) for rules, headings and labels.
- Canary second sheet for the slip and memos; white carbon sheet beneath.
- Stamps carry the only saturated red/green/violet, and only as verdicts.
- Typed (Courier Prime) for values a clerk would fill in: run counts, p-values, deal fields.

## Colors

### Primary
- **Form ink** (#213588, scale #182557–#eef1fb): every rule, heading, label and primary button.

### Secondary
- **Canary** (#fffbe8 / #fdf4bf): the slip, memos, getting-started card, placeholder notices.

### Tertiary (verdict inks)
- **Stamp red** (#c4281c) blocked; **stamp green** (#1b7a3d) approved; **stamp violet** (#5a3a9c) no decision. Tailwind's red/emerald/violet scales are remapped to these inks.

### Neutral
- **Paper** (#f6f7fa) page ground, **Sheet** (#ffffff) cards, cool greys for text (#101828 / #344054 / #475467).

### Named Rules
**The Stamp Ink Rule.** Red, green and violet mean a verdict. Never use them for decoration, links or brand accents.

## Typography

**Display / UI:** Archivo Variable (width axis used: 100 body, 112 display, 125 form titles)
**Typed:** Courier Prime

### Hierarchy
- **Display** (800, 40–62px, wdth 112): marketing headlines.
- **Form title** (800, uppercase, wdth 125): slip headers, plan names, section labels on forms.
- **Body** (400, 15–18px, 1.55).
- **Label** (600, 11px, uppercase, 0.08em tracking, form ink): field captions.
- **Typed** (13–14px): values on the slip, statistics.

## Layout

Marketing: 1152px container, hero copy beside the slip (stacks under 1024px). App: 240px sidebar (68px icon rail under lg), 56px top bar, content to 1240px. Ruled tables with a 2px form-ink header rule.

## Elevation & Depth

Paper-on-desk depth: the slip sits on a slightly rotated white carbon sheet (`shadow-sheet`). Cards use a faint form-ink shadow; overlays use `shadow-lift`.

## Shapes

Near-square: 2px sheets, 3px controls, 5px large panels. Perforated top edge (`.perf-top`) on the slip. Stamps are double-ruled rounded rectangles with worn ink (SVG turbulence mask).

## Components

### Routing slip (`src/components/slip/RoutingSlip.tsx`)
Canary sheet; header with deal, page under review and the copy toggle; five numbered desks; footer with committee support. All values come from `src/data/lab.json` via `src/data/committee.ts`.

### Stamp (`src/components/slip/Stamp.tsx`)
SVG impression, `animate-thump` (340ms, strong ease-out), re-keyed to replay; respects reduced motion.

### Buttons
Primary form-ink fill; secondary white with form-ink border; `scale(0.97)` press.

### Onboarding
`/start` sign-up → welcome memo (To / Re header, four steps) → sidebar "Getting started" checklist completed by visiting the sample deal tabs and the spar list.

## Do's and Don'ts

- Do show every effect with its run counts and p-value, and say "not re-measured" where a desk was not re-run.
- Do state that edited copy in the experiment is hypothetical.
- Don't stamp a verdict the data does not support (a 1-in-18 win is still "No decision").
- Don't add decorative grid or line-field backgrounds.
- Don't invent customers or testimonials; prices are flagged placeholders in `src/data/pricing.ts`.
