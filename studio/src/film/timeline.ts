/**
 * The film's cut, in frames at 30 fps. It is one unbroken shot of the relief
 * model, so a scene here is a beat in that shot: when its words are up and
 * where the camera is by then (shot.ts). The score (scripts/sound.ts) reads
 * the same numbers, so every sound lands on the frame its picture does.
 */
import { NOTICE_PINS } from "./data";
import TAKES from "./takes.json";

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

/** A beat's camera move starts OVERLAP frames before the last one's words are gone. */
export const OVERLAP = 14;
export const SCENES = {
  title: { from: 0, duration: 126 },
  country: { from: 112, duration: 186 },
  layers: { from: 284, duration: 286 },
  notices: { from: 556, duration: 222 },
  route: { from: 764, duration: 276 },
  process: { from: 1026, duration: 176 },
  end: { from: 1176, duration: 144 },
} as const;
export type Beat = keyof typeof SCENES;
export const DURATION = SCENES.end.from + SCENES.end.duration;

/**
 * What the phone plays: stretches of the recordings (scripts/record.ts), each
 * from a frame of the film. A stretch holds its last frame until the next.
 */
export interface Cue {
  at: number;
  take: keyof typeof TAKES;
  from: number;
  to: number;
}
const { open, adverts, route } = TAKES;
export const CUES: Cue[] = [
  { at: SCENES.country.from + 34, take: "open", from: open.marks.press - 4, to: open.marks.province - 1 },
  { at: SCENES.layers.from + 4, take: "open", from: open.marks.province, to: open.frames - 1 },
  { at: SCENES.notices.from, take: "adverts", from: 0, to: adverts.marks.ask - 1 },
  { at: SCENES.route.from - 2, take: "adverts", from: adverts.marks.ask - 1, to: adverts.frames - 1 },
  { at: SCENES.route.from + 5, take: "route", from: 4, to: route.frames - 1 },
  { at: SCENES.process.from + 60, take: "open", from: 0, to: 0 },
];
/** The film's frame at which a recording reaches one of its marks. */
const when = (cue: number, mark: number) => CUES[cue].at + mark - CUES[cue].from;

/** The finger's moves that the land itself answers. */
export const MOVES = {
  pull: when(0, open.marks.pull),
  apart: when(0, open.marks.apart),
  province: when(1, open.marks.province + 5),
  district: when(1, open.marks.district + 5),
  country: when(2, adverts.marks.country + 5),
};
/** Every frame a finger comes down on, for the score. */
export const TAPS = CUES.flatMap(({ at, take, from, to }) =>
  (TAKES[take].touch as (number[] | null)[]).flatMap((f, i, all) =>
    i >= from && i <= to && f && !all[i - 1] ? [at + i - from] : [],
  ),
);

/** Inside the notices beat: the camera arrives, then pins go in west to east. */
export const PINS_START = 54;
export const PIN_STEP = 4;
/** From a pin appearing above the land to its point going in. */
export const PIN_FALL = 8;
export const PIN_COUNT = NOTICE_PINS.length;
/** The film frame on which a pin's point meets the ground. */
export const pinLands = (index: number) => SCENES.notices.from + PINS_START + index * PIN_STEP + PIN_FALL;

/** Inside the layers beat, once the district is chosen: the order the stack opens in, land first. */
export const LAYERS_START = 100;
export const LAYER_STEP = 14;
export const layerNamed = (index: number) => SCENES.layers.from + LAYERS_START + 30 + index * LAYER_STEP;

/** Inside the process beat: each stage bar grows in turn. */
export const STAGE_START = 14;
export const STAGE_STEP = 11;
