# Brief: launch film

**For** people who farm or want to, and the officials and advisers who help them.
**Says** the state leases farmland, this app shows where it is and what it is like, four questions find a way in, and the process takes about three months.
**Length** 44 seconds, 1920 × 1080, 30 fps, with sound. It must work muted: every point is on screen as text.

## The idea

One unbroken shot of the app's relief model, and beside it the app itself on a phone, used by one finger. What the finger does, the land does: it is the same model, and the film shows both at once.

## Beats

1. **Title** (0–4 s). The land up close. "Open the land." The phone comes in, with the site's address at the top of it.
2. **Country** (4–10 s). The finger pulls the slider and the land parts into its provinces, each named. "9 provinces, 52 districts."
3. **Layers** (9.5–19 s). The finger picks the Western Cape, then Cape Winelands. The district lifts out and opens into land cover, soil, rain and state land, each with one sourced fact.
4. **Notices** (18.5–26 s). The finger opens the adverts. The land closes and a pin goes in for each reviewed one while they are counted; a pin that holds several says how many. Says that pins mark districts, not farms.
5. **Route** (25.5–34.5 s). Close on the phone. "Four questions find your route": they are answered as an example, and the answer comes up.
6. **Process** (34–40 s). The five stages after the closing day, to scale, on a white sheet. "About 87 days to a signed lease."
7. **End** (39–44 s). The name, what it is for, and the address, beside the app.

## Rules

- Every number comes from the app's own content and carries its source and date on screen (AGENTS.md, rules 1 and 2).
- The model, the palette (`PAGE` in `src/design/ramps.ts`) and the type (Gentium Book Plus, Source Sans 3) are the app's.
- No cuts, and nothing on screen that the app does not have. The phone plays recordings of the app (`npm run record`), never a drawing of it.
- The address is `site` in `launch.json`.
- No stock footage, no stock music: the score is synthesised in `scripts/sound.ts`.

## Acceptance

`npm run review` checks the render against `launch.json`: length, size, frame rate, an audio track, loudness within 1.5 LU of −16 LUFS with true peak under −1 dBTP, no black gaps and no frozen stretches. It writes a contact sheet and a still from every scene for a person to look at before `npm run ship`.
