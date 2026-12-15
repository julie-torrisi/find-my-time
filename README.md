# Find My Time

A Chrome extension that shows your own free/busy on booking pages (Calendly, GoodTime, and more), ranks the open slots, and tells you why each one fits.

**Fully local:** there's no server and no analytics, and your calendar data never leaves your browser. It suggests times only and never books for you.

> **Status: working prototype, Calendly only, unstyled.** Connect a calendar feed (ICS), open a Calendly booking page, and click **Find my best 3 · next 2 weeks**. It checks every open day in the next 14 days, ranks the times against your calendar, and explains each pick. Google and Microsoft sign-in, GoodTime, settings and the visual design are not built yet.

## How it works

1. **Reads the page like a person would.** It looks at the dates and times shown on screen. To check other days it clicks date cells only, never a time, "Next" or "Confirm", then puts the page back.
2. **Checks your free/busy on your device.** Your calendar feed is fetched by the extension and kept in browser memory for 15 minutes. Only start, end and busy/free are read. No titles.
3. **Ranks with plain rules.** Hard filters remove conflicts, times outside your hours and times with no break. Scoring rules prefer times next to existing meetings, keep other days open, and avoid lunch and Friday afternoons. Each pick shows the rule that fired as its reason.

Results show in a small panel on the page and in Chrome's side panel (toolbar icon › **Open side panel**).

## Develop

```bash
npm install
npm run build      # outputs dist/
npm test
npm run lint
```

Load it in Chrome: go to `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and pick `dist/`.

## Try it

1. `npm install && npm run build`, then load `dist/` with **Load unpacked** on `chrome://extensions`.
2. Open the extension's options page and paste your calendar's secret ICS address. It works like a password, so keep it out of chats and screenshots.
3. Open a Calendly booking link and click **Find my best 3 · next 2 weeks**.

## License

MIT
