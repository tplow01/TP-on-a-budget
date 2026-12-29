---
colors:
  primitives:
    expressive:
      brown:
        "100": 26.7 49.1% 89.2%
        "300": 26.2 39.7% 64.9%
        "500": 24.4 48.7% 36.7%
        "700": 24.3 51.9% 26.1%
        "900": 24.9 54.7% 14.7%
      pink:
        "100": 323.6 70% 92.2%
        "300": 324.1 67.6% 73.3%
        "500": 325.9 63.3% 52%
        "700": 325.6 64.2% 37.3%
        "900": 324.3 67% 20.2%
      primary:
        "100": 0 86.7% 94.1%
        "300": 358.3 82.8% 74.9%
        "500": 357.7 74.9% 48.4%
        "700": 357.4 76.2% 36.3%
        "900": 357.1 79% 20.6%
      secondary:
        "100": 207.9 66.7% 91.8%
        "300": 206.2 71.2% 74.1%
        "500": 205.5 88.2% 36.7%
        "700": 206.3 86% 28%
        "900": 206.8 86% 16.9%
      tertiary:
        "100": 33.5 95.6% 91.2%
        "300": 32.9 94% 73.7%
        "500": 32.8 93.2% 54.1%
        "700": 30.5 89.7% 38.2%
        "900": 30 92.5% 20.8%
    neutral:
      board:
        "100": 120 36% 95.1%
        "300": 127.2 33.3% 85.3%
        "500": 130 25.4% 76.9%
        "700": 133.5 19.7% 30.8%
        "900": 145.3 21.8% 17.1%
      ink:
        "100": 0 0% 100%
        "300": 60 10.7% 89%
        "500": 60 2.1% 53.1%
        "700": 0 0% 18%
        "900": 0 0% 6.7%
    status:
      danger:
        "100": 6.2 78.4% 92.7%
        "300": 6.3 74.8% 75.1%
        "500": 4.2 76.5% 40%
        "700": 4.1 76.3% 29.8%
        "900": 4.5 77% 17.1%
      success:
        "100": 136.8 49% 90%
        "300": 137.4 45.8% 67.5%
        "500": 141.7 69.5% 29.6%
        "700": 142 69.9% 22.2%
        "900": 142.7 71.4% 12.4%
      warning:
        "100": 52.5 100% 89%
        "300": 54.5 94.6% 70.8%
        "500": 52.7 89.2% 52.9%
        "700": 51.7 90.9% 34.5%
        "900": 51.6 91.5% 18.4%
  semantic:
    accent: "{color.expressive.tertiary.500}"
    accent-foreground: "{color.neutral.ink.900}"
    background: "{color.neutral.board.300}"
    border: "{color.neutral.ink.900}"
    card: "{color.neutral.board.100}"
    card-foreground: "{color.neutral.ink.900}"
    destructive: "{color.status.danger.500}"
    destructive-foreground: "{color.neutral.ink.100}"
    foreground: "{color.neutral.ink.900}"
    input: "{color.neutral.ink.900}"
    muted: "{color.neutral.board.500}"
    muted-foreground: "{color.neutral.board.700}"
    popover: "{color.neutral.ink.100}"
    popover-foreground: "{color.neutral.ink.900}"
    primary: "{color.expressive.primary.500}"
    primary-foreground: "{color.neutral.ink.100}"
    ring: "{color.expressive.secondary.500}"
    secondary: "{color.expressive.secondary.500}"
    secondary-foreground: "{color.neutral.ink.100}"
    success: "{color.status.success.500}"
    success-foreground: "{color.neutral.ink.100}"
    warning: "{color.status.warning.500}"
    warning-foreground: "{color.neutral.ink.900}"
description: "Classic property-trading board game: mint board surface, thin
  soft green-black lines, square corners, no drop shadows, Go-red primary,
  Park-Lane blue and Chance-orange accents, colour bands on cards, bold
  geometric caps."
font:
  dm-sans:
    cssFamilyName: DM Sans
    fallback: sans-serif
    source: google
    sourceFamilyId: DM Sans
  montserrat:
    cssFamilyName: Montserrat
    fallback: sans-serif
    source: google
    sourceFamilyId: Montserrat
  space-mono:
    cssFamilyName: Space Mono
    fallback: monospace
    source: google
    sourceFamilyId: Space Mono
id: 78ba8b82-ed4c-47ec-a1f4-324ca10598df
radii:
  full: 9999px
  lg: 0px
  md: 0px
  none: 0px
  sm: 0px
  xl: 0.625rem
spacing:
  2xl: 3rem
  3xl: 4.5rem
  lg: 1.5rem
  md: 1rem
  sm: 0.5rem
  xl: 2rem
  xs: 0.25rem
type:
  scale:
    body:
      fontKey: dm-sans
      fontSize: 1rem
      fontStyle: normal
      letterSpacing: normal
      lineHeight: "1.55"
    caption:
      fontKey: space-mono
      fontSize: 0.75rem
      fontStyle: normal
      letterSpacing: 0.01em
      lineHeight: "1.4"
    display:
      fontKey: montserrat
      fontSize: 3.75rem
      fontStyle: normal
      letterSpacing: -0.02em
      lineHeight: "1"
    heading:
      fontKey: montserrat
      fontSize: 1.5rem
      fontStyle: normal
      letterSpacing: 0.01em
      lineHeight: "1.2"
    label:
      fontKey: montserrat
      fontSize: 0.8125rem
      fontStyle: normal
      letterSpacing: 0.06em
      lineHeight: "1.3"
  weights:
    body: 400
    caption: 400
    display: 900
    heading: 800
    label: 700
version: 1
---

Classic property-trading board game: a mint board, cards that read as title deeds, bold geometric caps.

## Lines and corners

Lines are a thin, soft green-black (`--line`, `--line-soft` in `client/board.css`), never pure black or heavy. Corners are square. No drop shadows. Round shapes are only for dots, badges and radios.

## Cards

A card is a bordered `bg-card` box with a colour band (`.deed-band`) across the top and a `.card-title` name, the one card heading style. A tab's cards are `h2`, sub-groups inside them `h3`.

## Sheets

Full-screen detail views use `components/shared/Sheet.tsx`: a colour plate holding an eyebrow and title, scrolling content, and one Close or Back button in its own bar.

## Type scale

The only text sizes: `text-fine` (11px), `text-caption` (12), `text-label` (13), `text-row` (15), `text-body` (16), `text-title` (20), `text-amount` (28), `text-figure` (44). Do not use `text-[Npx]`.

## Colour

Category colours (`SPEND_GROUPS` in `client/lib/spendGroups.ts`) mean a spending category: its deed, sheet plate and dots. Card bands are decoration from the palette (`primary`, `secondary`, `accent`, `success`, `warning`, `pink`); neighbouring cards differ. Refunds show a minus sign.

## Over a limit

A striped bar (`.bar-over`) means over. Red alone does not, because Shopping is red.
