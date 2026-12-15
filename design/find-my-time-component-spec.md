# Find My Time · system design package · v0.2 (2026-12-14)

For the Find My Time extension Project. Build happens there; this package is the system.
Tokens: `find-my-time-tokens.css` (paste as is; components read `--fmt-*` only).
System: JTC · Site v2, Navy periwinkle palette. Dark only. Coral retired.
Scope: proof screens for the 30–60 s video (side panel + Calendly badges). Popup, options page, fit-map and icons come later.

## Decisions (Julie, 12/14)
| # | Decision |
|---|---|
| D1 | System = JTC · Site v2. JTC Dot archived, not used |
| D2 | Palette = Navy periwinkle. Coral retired everywhere |
| D3 | Fit-map dots on Calendly's date grid: later, not in the proof |
| D4 | Badges on Calendly use a solid dark surface (periwinkle void), because the accent alone is 1.76:1 on white |
| D5 | Muted text (dusk) only on `--fmt-surface`. On raised surfaces use secondary (mist) |
| D6 | `--fmt-border` is decorative only (2.64:1). Interactive edges use accent or a fill |
| D7 | Package only. No Figma frames from the Stack; the build Project designs in code from these tokens |
| D8 | Type face = system-ui (no bundled fonts; the extension is fully local). Sizes and weights unchanged |
| D9 | Best badge rank chip = 14px (`--fmt-size-badge-rank`), eyebrow type role, on-accent on accent (10.73) |
| D10 | Icons = Iconly Light-outline (Site v2 set): warning, error, chevron. Julie confirmed her license covers this repo (12/14) |
| D11 | "Not on a booking page" is a warning banner, not an error. Copy: "Find My Time works on Calendly booking pages. Open one in this tab to see your best times." |

## Locked
Suggests only, never books. Fully local. Reasons come from rules, not AI. Subtle motion plus a dot loader; reduced motion = fades only, loader shows a static frame.

## Contrast (WCAG 2.1, computed by script 12/14; Calendly white assumed #FFFFFF, unchecked)
| Pair | Ratio | Need | Result |
|---|---|---|---|
| text-primary on surface / raised | 17.44 / 15.06 | 4.5 | pass |
| text-secondary on surface / raised | 6.56 / 5.67 | 4.5 | pass |
| text-muted on surface | 4.61 | 4.5 | pass |
| text-muted on raised | 3.98 | 4.5 | FAIL → rule D5 |
| accent on surface / raised | 10.73 / 9.27 | 4.5 | pass |
| on-accent text on accent | 10.73 | 4.5 | pass |
| on-accent text on accent-hover | 12.60 | 4.5 | pass |
| icon (text-primary) on surface / raised | 17.44 / 15.06 | 3 | pass |
| banner bar amber / red on raised | 9.30 / 5.09 | 3 | pass |
| verdict fits / tight on surface | 10.25 / 10.76 | 4.5 | pass |
| status error on surface / raised | 5.89 / 5.09 | 4.5 | pass |
| badge surface vs white page | 18.87 | 3 | pass |
| accent alone on white page | 1.76 | 3 | FAIL → rule D4 |
| border on surface | 2.64 | 3 | decorative only → rule D6 |

## Components

### Panel
Chrome side panel root. Background `--fmt-surface`. Padding `--fmt-space-4`. Sections stacked with `--fmt-space-5` gap.
Parts top to bottom: Header · PrimaryButton · content state (Scanning / Results / Empty / Connect / Error) · HiddenList · Footer.
- Header: "Find My Time" in `--fmt-text-title`, primary. Connected-calendar line below in caption, secondary.
- Footer: "Suggestions only. You pick and book." caption, muted, top divider `--fmt-border` 1px.

### PrimaryButton
Label "Find my best 3 · next 2 weeks". Font `--fmt-font-ui` 600 14/20. Height `--fmt-size-button`. Padding 0 `--fmt-space-4`. Radius `--fmt-radius-s`. Full width.
| State | Fill | Text | Notes |
|---|---|---|---|
| Default | accent | on-accent | |
| Hover | accent-hover | on-accent | `--fmt-dur-fast` |
| Pressed | same as hover, scale .98 | on-accent | `--fmt-dur-instant` |
| Focus | default + `--fmt-size-focus-ring` ring and offset | | |
| Disabled (scanning) | raised | secondary | not clickable, label "Checking…" |

### DotLoader
5 × 5 dot grid clipped to a circle (21 dots). Dot 3px, gap 2px (about 23px square). One dot lit at a time in reading order, `steps()` timing, `--fmt-loader-step` 80ms per dot (about 1.7 s per cycle), opacity only. Lit `--fmt-loader-lit`, rest `--fmt-loader-dim`.
Paired with scanning text to its right: "Checking Thu, Dec 17 (4 of 9)", body, secondary; the count uses `--fmt-numeric`.
Reduced motion: static frame with the center dot lit; the text still updates.
Waits over about 5 s: same loader keeps cycling (the 9 × 3 scan matrix is a later option, see Parking lot).

### ResultRow (top 3)
Card on `--fmt-surface-raised`, radius `--fmt-radius-m`, padding `--fmt-space-4`, gap `--fmt-space-3` between rows.
Layout: rank chip on the left (`--fmt-size-rank-chip` circle, accent fill, on-accent text, label 13/16 500, numerals 1–3) · text block:
1. Day and time: "Thu, Dec 17 · 10:30 AM" body 14/20 600, primary
2. Reason: one line, body, secondary (never muted, rule D5)
3. Optional second reason: caption, secondary
4. "Go to this time" link: label, accent, underline on hover and focus; scrolls the Calendly page to that time button and pulses its badge once
States: default · hover (elevation-1 becomes accent 1px inset) · focus (focus ring on the card link) · highlighted (after "Go to", 1 pulse).
Enter: rows fade in and rise `--fmt-dist-enter` over `--fmt-dur-std`, staggered `--fmt-stagger`. Reorder: rows move to new positions over `--fmt-dur-flow` with `--fmt-ease` (transform only). Reduced motion: fade only.

### VerdictBadge (on Calendly's page)
Drawn next to each Calendly time button. Solid `--fmt-badge-surface`, radius `--fmt-radius-s`, height `--fmt-size-badge`, padding 0 `--fmt-space-2`, `--fmt-elevation-badge`. A `--fmt-size-verdict-dot` dot in the verdict color, then the label in caption 12/16 500, `--fmt-badge-text`.
| Verdict | Dot / mark | Label |
|---|---|---|
| best | rank numeral 1–3 on a `--fmt-size-badge-rank` accent chip, on-accent text, eyebrow type role | "Best 1" |
| fits | verdict-fits | "Fits" |
| tight | verdict-tight | "Tight" |
| hidden | verdict-hidden | "Hidden" (only if Calendly still shows that time) |
Hover and focus: tooltip with the reason, same surface, body 13/16, max width `--fmt-size-tooltip-max`, appears after 150ms, `--fmt-dur-fast` fade. Badges are focusable (keyboard reaches the reason).
Reveal: fade plus 4px rise over `--fmt-dur-std`, staggered `--fmt-stagger`, max 6 steps, then the rest appear together. Reduced motion: fade only.
Never covers Calendly's own button text; sits after it with `--fmt-space-2` gap.

### HiddenList
Collapsible "Why some times are hidden (N)". Header in label, secondary, chevron icon after the label (rotates 180° when open, `--fmt-dur-std`; reduced motion: swaps without rotating). Expanded: each row "Tue, Dec 15 · 2:00 PM · Overlaps Focus block" in caption; time in secondary, reason in muted (on surface, rule D5). Divider `--fmt-border`. Expand over `--fmt-dur-std`, collapse `--fmt-dur-quick`.

### EmptyState
Shown when no time fits. Static DotLoader frame (all dim) as the mark · title "No good options in the next 2 weeks" body 600 primary · line "Try widening your hours or buffer in Options." body secondary · secondary text button "Open Options".

### Banner (warning / error)
On raised, radius `--fmt-radius-s`, padding `--fmt-space-3`, left `--fmt-size-banner-bar` bar in status color, icon + text body 14/20 primary, optional action link in accent. Icon and text gap `--fmt-space-2`.
- Connect state (warning): "Connect a calendar to see your best times." Action: "Connect calendar".
- Not on a booking page (warning): "Find My Time works on Calendly booking pages. Open one in this tab to see your best times." No action.
- Error: "Couldn't read this booking page. Refresh and try again." Action: "Try again".

### Icons
Iconly Light-outline, the Site v2 set. Drawn on a 24 grid with a 1.5 line; shown at `--fmt-size-icon` (20px, the smallest allowed). Inline SVG, `fill`/`stroke` = `currentColor`, colored `--fmt-text-primary` (Site v2 rule: icons are white on dark, never status-colored; the status color lives on the bar). Decorative next to text, so `aria-hidden="true"`.
| Use | Iconly icon (name unchecked) | Where |
|---|---|---|
| Warning | Danger (triangle) | Banner, warning |
| Error | Close Square | Banner, error |
| Chevron | Arrow - Down 2 | HiddenList header |

## Accessibility
- Every interactive target is 44px tall in the panel (badges are 20px on the host page but get a 24 × 24 minimum hit area).
- Focus ring on every interactive element: 2px `--fmt-focus-ring`, 2px offset.
- Results announced in an `aria-live="polite"` region ("Found 3 best times").
- Loader has `role="status"` with the "Checking …" text; dots are `aria-hidden`.

## SYSTEM GAPs
- Closed in v0.2: Navy periwinkle values (match Julie's Brand tokens.json, checked 12/14) · G3 space and radius (match tokens.json, checked 12/14) · build gaps 1–5 (fonts, size tokens, badge rank chip, icons spec, not-on-booking-page copy).
- [SYSTEM GAP] G6 Missing: the 3 Iconly SVG files (the Julie's Brand artifact holds the icon README, not the SVGs) · Needed for: Banner and HiddenList icons · Proposed: export Danger, Close Square and Arrow - Down 2 from Julie's Figma icon file (04_Icons) as 24 × 24 SVG with currentColor, into design/icons/ · Fallback: bar only for Banner, native <details> marker for HiddenList · Proceed with proposed or fallback?
- [SYSTEM GAP] G2 Missing: UI type roles at 11–14px · Needed for: panel text and badges · Proposed: title 600 16/22, body 400 14/20, label 500 13/16, caption 400 12/16, eyebrow 500 11/14 caps, all system-ui · Fallback: site/eyebrow and site/body at their sm sizes · Proceed with proposed or fallback?
- [SYSTEM GAP] G3 Missing: Site · Space and radius values (the 12 variables exist in Figma; values aren't recorded in the Stack) · Needed for: padding, gaps, radii · Proposed: read Site · Space and swap values in the token file · Fallback: approved 4-pt scale and radii s 8 / m 16 / pill (10/29), used in v0.1 · Proceed with proposed or fallback?
- [SYSTEM GAP] G4 Missing: a small-element shadow · Needed for: badges on Calendly's white page · Proposed: `0 1px 2px` void at 24% · Fallback: no shadow (badge still passes at 18.87:1) · Proceed with proposed or fallback?
- [SYSTEM GAP] G5 Missing: confirmation that Stage 7 motion values are live in Site · Motion · Needed for: every duration and easing · Proposed: Stage 7 proposal values (12/5) as used in the token file · Fallback: the same values; only names could change · Proceed with proposed or fallback?

## Changelog
- v0.2 · 2026-12-14: system-ui face (no bundled fonts) · size tokens (--fmt-size-*) · Best badge rank chip 14px confirmed · icon spec (Iconly Light-outline, 20px, currentColor) · "not on a booking page" warning copy · button hover uses accent-hover · palette and space/radius values checked against tokens.json · new gap G6 (icon SVG files).
- v0.1 · 2026-12-14: first package.

## Parking lot
- 9 × 3 scan matrix for long waits.
- Verify Calendly's page white value and button height in the build Project before badge placement.
