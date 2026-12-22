import { STAGES, type Stage } from "@/content/process";

const DAY = 86_400_000;

export interface StageDates {
  stage: Stage;
  /** When the stage would end if it took its typical time. */
  ends: string;
}

/**
 * When each committee would be done with an application, counted from the
 * advert's closing day. That day is the first stage, so it ends there.
 *
 * These are the typical durations from the guide laid end to end. Nothing
 * here knows how one application is going.
 */
export function stageDates(closes: string): StageDates[] {
  let day = -1;
  return STAGES.map((stage) => {
    day += stage.days;
    return { stage, ends: new Date(Date.parse(closes) + day * DAY).toISOString() };
  });
}

/** From the national decision to the last day for signing the lease. */
export function decisionRange(closes: string): { decided: string; signed: string } {
  const [decided, signed] = stageDates(closes).slice(-2);
  return { decided: decided.ends, signed: signed.ends };
}
