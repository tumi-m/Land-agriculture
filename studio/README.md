# Motion studio

Films, explainers, title cards and sound for the Land Locator, built from the app's own data and geometry. A separate npm package: the web app never installs or bundles anything here, and Vercel skips the folder (`.vercelignore`).

```sh
cd studio
npm ci
npm run loop     # brief → design → record → sound → render → review → ship
```

The working guide, including the rules every frame has to follow, is the `motion-studio` skill in `.agents/skills/motion-studio/SKILL.md`.

## What it makes

| | Source | Output |
| --- | --- | --- |
| Launch film, 44 s | `src/film/*` (Remotion) | `out/ship/launch.mp4`, `launch-720p.mp4`, `launch.webm`, `poster.jpg` |
| Process explainer, ~21 s | `explainers/` (Motion Canvas) | `out/explainers/process.mp4` |
| Title card and poster | `scripts/design.tsx` (Satori, SVGO, resvg) | `public/design/` |
| Score and interface cues | `scripts/sound.ts` | `public/sound/score.wav`, and `../public/sounds/` for the app |

The film is one unbroken shot of the app's own relief model, built by the same code in `../src/scene`, with the app itself on a phone beside it: one finger pulls the nine provinces apart, opens a district into its layers, reads the lease adverts while they are pinned and counted, and answers the four questions; then the five stages after the closing day, to scale, the name and the address. The camera is `src/film/shot.ts`, the set is `src/film/LandStage.tsx` (React Three Fiber, Drei, postprocessing), the phone is `src/film/Phone.tsx`, and the words over it are `src/film/Words.tsx` and `Names.tsx` (GSAP SplitText). Every number on screen is counted from the app's modules and carries its source and date.

## The phone

`npm run record` films the app before the film can be rendered. Build and start the app first (`npm run build && npx next start -p 3130` in the repo root). It steps the page's clock one frame at a time, so the recording is smooth however slow the machine, and takes about four minutes without a GPU. It writes the frames to `public/app/`, which is not committed, and their lengths and the finger's path to `src/film/takes.json`, which is: the cut, the land and the score all take their timing from it. Record again when the app's look changes.

## Environment

| Variable | Default | |
| --- | --- | --- |
| `REMOTION_GL` | `angle` | `swangle` where there is no GPU. (`swiftshader` gives no WebGL at all in recent Chromium.) |
| `REMOTION_PARTS` | 4 with `swangle`, else 1 | Stretches of the film rendered at once, each in its own browser, then joined. |
| `REMOTION_BROWSER` | Remotion's own download | Path to a Chromium to render with, for the film and the explainers. |
| `SITE_URL` | `site` in `briefs/launch.json` | The address on the phone and the end card. |
| `APP_URL` | `http://localhost:3130` | The running app that `npm run record` films. |

Without a GPU the 3D scene renders at a few seconds a frame; the whole film takes about 15 minutes on four cores.

## Review

`npm run review` fails the render unless it is 44 s of 1920 × 1080 at 30 fps with all 1320 frames (counted by Mediabunny, independently of FFmpeg), has an audio track at −16 LUFS ± 1.5 with true peak under −1 dBTP, has no black gaps and nothing frozen for 1.5 s, and every scene has a picture on it. It writes `out/review/report.md`, `contact-sheet.png` and a still per scene: look at them before `npm run ship`.

## Licences

- **Remotion** is free for individuals, non-profits and for-profit organisations of up to three employees. A larger for-profit organisation needs a company licence from remotion.pro before rendering with this package.
- **GSAP**, plugins included, is free for commercial use under its standard licence (gsap.com/standard-license).
- **FFmpeg** comes from `ffmpeg-static` and `ffprobe-static`, GPL builds used here as tools and never shipped in the app. Remotion's own FFmpeg lacks the filters review needs.
- **Satori**, **Mediabunny** and **resvg** are MPL-2.0. **postprocessing** is zlib. Motion Canvas, three.js, React Three Fiber, Drei, React Postprocessing and SVGO are MIT.
- **Gentium Book Plus** and **Source Sans 3** are OFL; `npm run design` copies their licences next to the font files.
- **Rapier** and **dotLottie** were in the first film and are not in this one: its motion is one camera move and one opening of the model, which need no physics and no authored animation.
- **Rive** is not used: it plays `.riv` files made in the Rive editor, and none has been made.
