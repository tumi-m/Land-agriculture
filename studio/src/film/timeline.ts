/**
 * The film's cut, in frames at 30 fps. It is one unbroken shot of the relief
 * model, so a scene here is a beat in that shot: when its words are up and
 * where the camera is by then (shot.ts). The score (scripts/sound.ts) reads
 * the same numbers, so every sound lands on the frame its picture does.
 */
import { NOTICE_PINS } from "./data";

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

/** A beat's camera move starts OVERLAP frames before the last one's words are gone. */
export const OVERLAP = 15;
export const SCENES = {
  title: { from: 0, duration: 135 },
  country: { from: 120, duration: 180 },
  layers: { from: 285, duration: 285 },
  notices: { from: 555, duration: 220 },
  process: { from: 760, duration: 175 },
  end: { from: 920, duration: 100 },
} as const;
export type Beat = keyof typeof SCENES;
export const DURATION = SCENES.end.from + SCENES.end.duration;

/** Inside the notices beat: the camera arrives, then pins go in west to east. */
export const PINS_START = 54;
export const PIN_STEP = 4;
/** From a pin appearing above the land to its point going in. */
export const PIN_FALL = 8;
export const PIN_COUNT = NOTICE_PINS.length;
/** The film frame on which a pin's point meets the ground. */
export const pinLands = (index: number) => SCENES.notices.from + PINS_START + index * PIN_STEP + PIN_FALL;

/** Inside the layers beat: the order the stack opens in, land first. */
export const LAYERS_START = 84;
export const LAYER_STEP = 14;
export const layerNamed = (index: number) => SCENES.layers.from + LAYERS_START + 30 + index * LAYER_STEP;

/** Inside the process beat: each stage bar grows in turn. */
export const STAGE_START = 25;
export const STAGE_STEP = 11;
