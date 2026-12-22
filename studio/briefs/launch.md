# Brief: launch film

**For** people who farm or want to, and the officials and advisers who help them.
**Says** the state leases farmland, this app shows where it is, and the process takes about three months.
**Length** 34 seconds, 1920 × 1080, 30 fps, with sound. It must work muted: every point is on screen as text.

## The idea

One unbroken shot of the app's relief model. The film does what a visitor will do: looks at the land, opens it, reads what is inside, and sees where the adverts are.

## Beats

1. **Title** (0–4.5 s). The land up close. "Open the land."
2. **Country** (4–10 s). It parts into its provinces, each named, with their district borders and a key to the colours. "9 provinces, 52 districts."
3. **Layers** (9.5–19 s). One district lifts out and opens into land cover, soil, rain and state land, each with one sourced fact.
4. **Notices** (18.5–26 s). The land closes and a pin goes in for each reviewed lease advert while they are counted; a pin that holds several says how many. Says that pins mark districts, not farms.
5. **Process** (25.5–31 s). The five stages after the closing day, to scale, on a white sheet. "About 87 days to a signed lease."
6. **End** (30.5–34 s). The name and what it is for, beside the land with its pins in.

## Rules

- Every number comes from the app's own content and carries its source and date on screen (AGENTS.md, rules 1 and 2).
- The model, the palette (`PAGE` in `src/design/ramps.ts`) and the type (Gentium Book Plus, Source Sans 3) are the app's.
- No cuts, and nothing on screen that the app does not have.
- No stock footage, no stock music: the score is synthesised in `scripts/sound.ts`.

## Acceptance

`npm run review` checks the render against `launch.json`: length, size, frame rate, an audio track, loudness within 1.5 LU of −16 LUFS with true peak under −1 dBTP, no black gaps and no frozen stretches. It writes a contact sheet and a still from every scene for a person to look at before `npm run ship`.
