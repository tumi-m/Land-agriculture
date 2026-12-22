# Motion studio

Films, explainers, title cards and sound for the Land Locator, built from the app's own data and geometry. A separate npm package: the web app never installs or bundles anything here, and Vercel skips the folder (`.vercelignore`).

```sh
cd studio
npm ci
npm run loop     # brief → design → sound → render → review → ship
```

The working guide, including the rules every frame has to follow, is the `motion-studio` skill in `.agents/skills/motion-studio/SKILL.md`.

## What it makes

| | Source | Output |
| --- | --- | --- |
| Launch film, 34 s | `src/film/*` (Remotion) | `out/ship/launch.mp4`, `launch-720p.mp4`, `launch.webm`, `poster.jpg` |
| Process explainer, ~21 s | `explainers/` (Motion Canvas) | `out/explainers/process.mp4` |
| Title card and poster | `scripts/design.tsx` (Satori, SVGO, resvg) | `public/design/` |
| Score and interface cues | `scripts/sound.ts` | `public/sound/score.wav`, and `../public/sounds/` for the app |

The film is one unbroken shot of the app's own relief model, built by the same code in `../src/scene`: the land up close; its nine provinces parting; one district lifting out and opening into its layers; a pin going in for each reviewed lease advert while they are counted; the five stages after the closing day, to scale; and the name. The camera is `src/film/shot.ts`, the set is `src/film/LandStage.tsx` (React Three Fiber, Drei, postprocessing), and the words over it are `src/film/Words.tsx` and `Names.tsx` (GSAP SplitText). Every number on screen is counted from the app's modules and carries its source and date.

## Environment

| Variable | Default | |
| --- | --- | --- |
| `REMOTION_GL` | `angle` | `swangle` where there is no GPU. (`swiftshader` gives no WebGL at all in recent Chromium.) |
| `REMOTION_PARTS` | 4 with `swangle`, else 1 | Stretches of the film rendered at once, each in its own browser, then joined. |
| `REMOTION_BROWSER` | Remotion's own download | Path to a Chromium to render with, for the film and the explainers. |
| `SITE_URL` | none | Printed on the end card when set. |

Without a GPU the 3D scene renders at a few seconds a frame; the whole film takes about 15 minutes on four cores.

## Review

`npm run review` fails the render unless it is 34 s of 1920 × 1080 at 30 fps with all 1020 frames (counted by Mediabunny, independently of FFmpeg), has an audio track at −16 LUFS ± 1.5 with true peak under −1 dBTP, has no black gaps and nothing frozen for 1.5 s, and every scene has a picture on it. It writes `out/review/report.md`, `contact-sheet.png` and a still per scene: look at them before `npm run ship`.

## Licences

- **Remotion** is free for individuals, non-profits and for-profit organisations of up to three employees. A larger for-profit organisation needs a company licence from remotion.pro before rendering with this package.
- **GSAP**, plugins included, is free for commercial use under its standard licence (gsap.com/standard-license).
- **FFmpeg** comes from `ffmpeg-static` and `ffprobe-static`, GPL builds used here as tools and never shipped in the app. Remotion's own FFmpeg lacks the filters review needs.
- **Satori**, **Mediabunny** and **resvg** are MPL-2.0. **postprocessing** is zlib. Motion Canvas, three.js, React Three Fiber, Drei, React Postprocessing and SVGO are MIT.
- **Gentium Book Plus** and **Source Sans 3** are OFL; `npm run design` copies their licences next to the font files.
- **Rapier** and **dotLottie** were in the first film and are not in this one: its motion is one camera move and one opening of the model, which need no physics and no authored animation.
- **Rive** is not used: it plays `.riv` files made in the Rive editor, and none has been made.
