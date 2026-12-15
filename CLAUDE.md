# Find My Time · rules for Claude Code

## Before any UI work
Read `design/` first: `README.md`, `find-my-time-tokens.css`, `find-my-time-component-spec.md`.
- Style only with `--fmt-*` tokens. No raw colors, sizes, fonts or durations in components.
- If something you need isn't in the tokens or spec, stop and write a SYSTEM GAP:
  `[SYSTEM GAP] Missing: <token/component> · Needed for: <use> · Proposed: <definition> · Fallback: <nearest existing> · Proceed with proposed or fallback?`
- Don't edit files in `design/`. They come from the Julie Stack; changes arrive by pull request.
- Follow the spec's contrast rules: muted text only on `--fmt-surface`; badges on Calendly always use the solid badge surface; `--fmt-border` is decorative only.

## Product rules (locked)
- Suggests only, never books. Clicks date cells only, never a time, "Next" or "Confirm".
- Fully local: no server, no analytics. Calendar data never leaves the browser.
- Ranking reasons come from rules, not AI.
- Dark only. Reduced motion: fades only, static loader frame.

## Scope
Proof scope first (side panel states + Calendly verdict badges). Anything else goes in one line under "Parking lot", not into the code.

## Before saying it works
Run `npm run build`, `npm test` and `npm run lint`, and say which ones passed. Show screenshots for UI changes.

## Privacy
Never put a calendar ICS address, token or real event data in code, tests, logs or chat.
