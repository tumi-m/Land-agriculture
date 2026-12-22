import type { CSSProperties } from "react";
import { LAND_RAMP_DARK, LAND_RAMP_LIGHT } from "@/design/ramps";

/** The palest a real amount may be. Anything paler belongs to zero. */
const FLOOR = 1.4;

/** The ramp's colour part-way between two of its steps. */
const between = (ramp: readonly string[], at: number) => {
  const low = Math.min(ramp.length - 2, Math.floor(at));
  const share = Math.round((at - low) * 100);
  return `color-mix(in oklab, ${ramp[low + 1]} ${share}%, ${ramp[low]})`;
};

/**
 * The colour of an amount, by day and by night: compare.css picks the one
 * for the theme. It deepens steadily with the amount, so two provinces look
 * alike only when their figures are. Zero keeps the palest step.
 */
export function shadeOf(value: number, most: number): CSSProperties {
  const top = LAND_RAMP_LIGHT.length - 1;
  // The square root gives small amounts room to differ from one another.
  const at = value > 0 ? FLOOR + Math.sqrt(value / most) * (top - FLOOR) : 0;
  return {
    "--day": between(LAND_RAMP_LIGHT, at),
    "--night": between(LAND_RAMP_DARK, at),
  } as CSSProperties;
}
