/**
 * The app, on a phone, used by one finger. The screen is the recording made
 * by scripts/record.ts, pixel for pixel; the phone round it, the address and
 * the mark under the finger are drawn here.
 */
import { AbsoluteFill, Img, staticFile } from "remotion";
import TAKES from "./takes.json";
import { PHONE } from "./phone";
import { clamp01, holdAt } from "./shot";
import { CUES, type Cue } from "./timeline";
import { PALETTE } from "./theme";
import { FONTS } from "../lib/fonts";

const { page, status, address, bezel, corner } = PHONE;
const WIDTH = page.width + bezel * 2;
const HEIGHT = page.height + status + address + bezel * 2;
/** Frames the mark takes to go once the finger lifts: the page may already have changed. */
const LIFT = 3;

type Touch = [number, number] | null;
const recorded = ({ at, from, to }: Cue, frame: number) => Math.min(to, Math.max(from, from + frame - at));
const picture = (cue: Cue, frame: number) =>
  staticFile(`app/${cue.take}/${String(recorded(cue, frame)).padStart(4, "0")}.jpg`);

/** Where the finger is, and how long it has been down or gone. */
function fingerAt(cue: Cue, frame: number) {
  const touch = TAKES[cue.take].touch as Touch[];
  const n = recorded(cue, frame);
  // On a held frame nothing is touching.
  const down = frame - cue.at <= cue.to - cue.from && touch[n];
  if (down) {
    let since = 0;
    while (since < 6 && touch[n - since - 1]) since++;
    return { at: down, press: clamp01((since + 1) / 4), lift: 0 };
  }
  for (let ago = 1; ago <= LIFT; ago++) {
    const last = touch[n - ago];
    if (last && frame - cue.at - ago >= 0 && frame - cue.at <= cue.to - cue.from) return { at: last, press: 1, lift: ago / (LIFT + 1) };
  }
  return null;
}

function Finger({ cue, frame }: { cue: Cue; frame: number }) {
  const finger = fingerAt(cue, frame);
  if (!finger) return null;
  const { at, press, lift } = finger;
  const size = 50 * (1.35 - 0.35 * press) * (1 + 0.7 * lift);
  return (
    <div
      style={{
        position: "absolute",
        left: at[0] - size / 2,
        top: at[1] - size / 2,
        width: size,
        height: size,
        borderRadius: "50%",
        background: "rgb(255 255 255 / 0.55)",
        border: `2.5px solid ${PALETTE.ink}`,
        boxShadow: "0 2px 10px rgb(12 38 48 / 0.35)",
        opacity: press * (1 - lift),
      }}
    />
  );
}

export function Phone({ frame, siteUrl }: { frame: number; siteUrl?: string }) {
  const { x, y, scale, turn } = holdAt(frame);
  if (y - (HEIGHT * scale) / 2 > 1080) return null;
  const now = Math.max(0, CUES.findLastIndex((c) => frame >= c.at));
  const cue = CUES[now];
  return (
    <AbsoluteFill style={{ perspective: 2600, perspectiveOrigin: `${x}px ${y}px` }}>
      <div
        style={{
          position: "absolute",
          left: x - WIDTH / 2,
          top: y - HEIGHT / 2,
          width: WIDTH,
          height: HEIGHT,
          transform: `scale(${scale}) rotateY(${turn}deg)`,
          borderRadius: corner,
          background: PALETTE.ink,
          // Lit from the upper left, like the land: a thin bright edge there, and the shadow away from it.
          boxShadow: [
            "inset 1.5px 1.5px 1px rgb(255 255 255 / 0.45)",
            "inset -1.5px -1.5px 1px rgb(0 0 0 / 0.6)",
            `${3 - turn * 0.25}px 3px 0 #06161c`,
            "10px 16px 24px rgb(12 38 48 / 0.28)",
            "34px 54px 90px rgb(12 38 48 / 0.34)",
          ].join(", "),
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: bezel,
            borderRadius: corner - bezel,
            overflow: "hidden",
            background: PALETTE.sea,
          }}
        >
          <div style={{ height: status, position: "relative" }}>
            <div style={{ position: "absolute", left: "50%", top: 11, width: 15, height: 15, marginLeft: -7, borderRadius: "50%", background: PALETTE.ink }} />
          </div>
          <div style={{ height: address, padding: "5px 14px 9px" }}>
            <div
              style={{
                height: 44,
                borderRadius: 22,
                background: PALETTE.paper,
                color: PALETTE.ink,
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "0 17px",
                fontFamily: FONTS.ui,
                fontWeight: 600,
                fontSize: 21,
                whiteSpace: "nowrap",
              }}
            >
              <svg width="15" height="18" viewBox="0 0 15 18" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="1.5" y="7.5" width="12" height="9" rx="2" fill="currentColor" />
                <path d="M4 7.5V5a3.5 3.5 0 0 1 7 0v2.5" />
              </svg>
              {siteUrl}
            </div>
          </div>
          <div style={{ position: "relative", width: page.width, height: page.height, overflow: "hidden" }}>
            <Img src={picture(cue, frame)} style={{ position: "absolute", width: "100%", height: "100%" }} />
            <Finger cue={cue} frame={frame} />
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
}
