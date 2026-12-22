import type { CSSProperties } from "react";
import { group } from "@/lib/format";
import { lengthText, type Sample } from "@/lib/measure";

const W = 320;
const H = 110;

/**
 * The ground along a line, seen from the side. The slider under it walks the
 * line: the map marks the same spot, by finger, mouse or arrow keys.
 */
export default function ProfileChart({
  samples,
  heights,
  at,
  onAt,
}: {
  samples: Sample[];
  heights: number[];
  at: number | null;
  onAt: (index: number) => void;
}) {
  const total = samples[samples.length - 1].along;
  const lowest = Math.min(...heights);
  const highest = Math.max(...heights);
  // Nearly flat ground is drawn nearly flat, not blown up to fill the chart.
  const span = Math.max(highest - lowest, total * 0.0025, 10);
  const x = (i: number) => (samples[i].along / total) * W;
  const y = (h: number) => H - 8 - ((h - lowest) / span) * (H - 20);
  const top = heights.map((h, i) => `${x(i).toFixed(1)},${y(h).toFixed(1)}`).join("L");
  const taller = (H - 20) / span / (W / total);
  const index = Math.min(at ?? 0, samples.length - 1);
  const reading = `${lengthText(samples[index].along)} along, ${group(heights[index])} m high`;

  return (
    <figure className="profile">
      <div className="profile-plot">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="profile-land" d={`M0,${H}L${top}L${W},${H}Z`} />
          <path className="profile-top" d={`M${top}`} />
        </svg>
        {at !== null && (
          <i
            aria-hidden="true"
            style={{ left: `${(x(index) / W) * 100}%`, top: `${(y(heights[index]) / H) * 100}%` }}
          />
        )}
        {/* Beside the heights they name; one is enough where they would touch. */}
        <span className="num" style={{ top: `${(y(highest) / H) * 100}%` }}>
          {group(highest)} m
        </span>
        {y(lowest) - y(highest) > 24 && (
          <span className="num" style={{ top: `${(y(lowest) / H) * 100}%` }}>
            {group(lowest)} m
          </span>
        )}
      </div>
      <div className="slider" style={{ "--at": index / (samples.length - 1) } as CSSProperties}>
        <input
          type="range"
          min={0}
          max={samples.length - 1}
          value={index}
          aria-label="Walk along the line"
          aria-valuetext={reading}
          onChange={(event) => onAt(Number(event.target.value))}
        />
      </div>
      <figcaption>
        <span className="num">{at === null ? "Slide to walk the line" : reading}</span>
        {taller >= 1.5 && <span>Heights drawn {group(taller)} times taller</span>}
      </figcaption>
    </figure>
  );
}
