# Design system package

The source of truth for how Find My Time looks. Build the UI from these files.

- `find-my-time-tokens.css`: every color, type, space, radius and motion value as `--fmt-*` custom properties. Components use these names only, never raw values.
- `icons/`: danger, close-square and chevron-down SVGs (Iconly Light-outline, currentColor).
- `find-my-time-component-spec.md`: components, states, sizes, spacing, motion, contrast checks, decisions and open system gaps.

System: JTC · Site v2, Navy periwinkle palette, dark only. Type: system-ui (nothing bundled).

## Where changes come from
These files are made in the Julie Stack Project (`claude/find-my-time/`). Don't edit them here. To change the design, update them in the Julie Stack and open a new pull request with the same paths.

Version: v0.3 · 2026-12-14

## Icons
Iconly Light-outline (the Site v2 set). Used under Julie Torrisi-Coffey's purchased Iconly license; not covered by this repo's MIT license.
