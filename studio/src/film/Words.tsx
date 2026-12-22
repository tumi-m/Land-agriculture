/**
 * What each beat says, over the land. Words come in fast and settle, and are
 * gone before the camera arrives somewhere new. Every figure is counted in
 * data.ts and carries its source and date.
 */
import { useRef, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { COUNTS, COVER, FEATURED_LAYERS, LAST_CLOSED, NOTICE_PINS, NOTICE_PLACEMENT, PROCESS, SOURCES } from "./data";
import { arrive, ease } from "./shot";
import { PIN_FALL, PINS_START, SCENES, STAGE_START, STAGE_STEP, pinLands } from "./timeline";
import { PALETTE } from "./theme";
import { FONTS } from "../lib/fonts";
import { SplitText, gsap, useTimeline } from "../lib/gsap";

export interface FilmProps {
  siteUrl?: string;
  /** A quick, rough render, for judging motion. */
  draft?: boolean;
  /** The picture alone, for stills that carry their own words. */
  wordless?: boolean;
}

const LEFT = 96;
const display: CSSProperties = { fontFamily: FONTS.letter, fontWeight: 700, letterSpacing: "-0.015em", lineHeight: 1 };
const lead: CSSProperties = { fontSize: 38, lineHeight: 1.3, textWrap: "balance" };
const note: CSSProperties = { fontSize: 22, lineHeight: 1.35, color: PALETTE.ink, textWrap: "pretty" };

/** The app's name, set as its header sets it. */
export function Wordmark({ size = 40 }: { size?: number }) {
  return (
    <div style={{ fontFamily: FONTS.letter, fontSize: size, lineHeight: 1, whiteSpace: "nowrap" }}>
      <b>Asbonge</b> Land Locator
    </div>
  );
}

/** Rises into place at `at`, and leaves with the beat. */
function Rise({ at, children, style }: { at: number; children: ReactNode; style?: CSSProperties }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = arrive(frame, at, at + 24);
  const out = ease(frame, durationInFrames - 20, durationInFrames - 4);
  return (
    <div style={{ ...style, opacity: Math.min(1, t * 1.4) * (1 - out), transform: `translateY(${(1 - t) * 26 - out * 14}px)` }}>
      {children}
    </div>
  );
}

export function TitleWords() {
  const scope = useRef<HTMLDivElement>(null);
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const out = ease(frame, durationInFrames - 22, durationInFrames - 4);
  useTimeline(scope, (tl) => {
    const headline = SplitText.create(".headline", { type: "lines,chars", mask: "lines" });
    // The masks are as tall as the line, which is shorter than a "p".
    gsap.set(headline.masks, { paddingBottom: "0.2em", marginBottom: "-0.2em" });
    tl.from(headline.chars, { yPercent: 125, duration: 1, ease: "power4.out", stagger: 0.035 }, 0.35);
  });
  return (
    <AbsoluteFill ref={scope} style={{ opacity: 1 - out }}>
      <Rise at={8} style={{ position: "absolute", left: LEFT, top: 84 }}>
        <Wordmark />
      </Rise>
      <div style={{ position: "absolute", left: LEFT, top: 236, width: 760 }}>
        <div className="headline" style={{ ...display, fontSize: 176, lineHeight: 1.02 }}>
          Open
          <br />
          the land.
        </div>
        <Rise at={36} style={{ marginTop: 30, width: 560 }}>
          <div style={lead}>
            Where South Africa’s state farmland is, what it is like, and how to apply for it.
          </div>
        </Rise>
      </div>
      <Rise at={52} style={{ position: "absolute", left: LEFT, bottom: 70, width: 480 }}>
        <div style={note}>{SOURCES.land}.</div>
      </Rise>
    </AbsoluteFill>
  );
}

export function CountryWords() {
  return (
    <AbsoluteFill>
      <Rise at={34} style={{ position: "absolute", left: LEFT, top: 92 }}>
        <div style={{ ...display, fontSize: 104 }}>
          {COUNTS.provinces} provinces,
          <br />
          {COUNTS.districts} districts
        </div>
      </Rise>
      <Rise at={48} style={{ position: "absolute", left: LEFT, bottom: 70, width: 500 }}>
        {COVER.map(({ name, tint }) => (
          <div key={name} style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 27, lineHeight: 1.4 }}>
            <span style={{ width: 30, height: 20, borderRadius: 4, background: tint }} />
            {name}
          </div>
        ))}
        <div style={{ ...note, marginTop: 20 }}>
          {SOURCES.cover}. {SOURCES.boundaries}.
        </div>
      </Rise>
    </AbsoluteFill>
  );
}

export function LayerWords() {
  return (
    <AbsoluteFill>
      <Rise at={56} style={{ position: "absolute", left: LEFT, top: 92, width: 900 }}>
        <div style={{ ...display, fontSize: 92 }}>{FEATURED_LAYERS.name.replace(/ District$/, "")}</div>
        <div style={{ ...lead, marginTop: 14, width: 560 }}>One district of {COUNTS.districts}. Each opens into what is known about it.</div>
      </Rise>
      <Rise at={150} style={{ position: "absolute", left: LEFT, bottom: 70, width: 520 }}>
        <div style={{ ...note, whiteSpace: "pre-line" }}>{FEATURED_LAYERS.note}</div>
      </Rise>
    </AbsoluteFill>
  );
}

export function NoticeWords() {
  const frame = useCurrentFrame();
  const now = frame + SCENES.notices.from;
  // Distinct notices whose pin is in: one with a pin in two districts counts once.
  const placed = new Set(NOTICE_PINS.flatMap((p, i) => (now >= pinLands(i) ? p.ids : []))).size;
  return (
    <AbsoluteFill>
      <Rise at={PINS_START + PIN_FALL} style={{ position: "absolute", left: LEFT, top: 92, width: 560 }}>
        <div style={{ ...display, fontSize: 250, color: PALETTE.state, fontVariantNumeric: "lining-nums tabular-nums" }}>
          {placed}
        </div>
        <div style={{ ...lead, fontSize: 42, lineHeight: 1.2, marginTop: 8 }}>
          of {COUNTS.notices} state farm lease adverts, pinned in {NOTICE_PINS.length} districts
        </div>
        <div style={{ fontSize: 30, lineHeight: 1.35, marginTop: 24, width: 540 }}>
          A pin marks a district, not a farm.
          <br />
          {NOTICE_PLACEMENT.awaiting > 0 &&
            `${NOTICE_PLACEMENT.awaiting} more await${NOTICE_PLACEMENT.awaiting === 1 ? "s its district" : " their districts"}.`}
          <br />
          All have closed, the last on {LAST_CLOSED}.
        </div>
      </Rise>
      <Rise at={PINS_START + 24} style={{ position: "absolute", left: LEFT, bottom: 70, width: 560 }}>
        <div style={note}>
          A number is the adverts at that pin.
          {NOTICE_PLACEMENT.spanning > 0 &&
            ` ${NOTICE_PLACEMENT.spanning} advert${NOTICE_PLACEMENT.spanning === 1 ? " spans two districts and is" : "s span two districts and are"} at both.`}
          <br />
          {SOURCES.notices}.
        </div>
      </Rise>
    </AbsoluteFill>
  );
}

const SHEET = 700;
const CHART = 1920 - LEFT * 2;
const dayX = (days: number) => (days / PROCESS.totalDays) * CHART;
const STARTS = PROCESS.stages.map((_, i) => PROCESS.stages.slice(0, i).reduce((sum, s) => sum + s.days, 0));
const ROW = 88;
const TICKS = [0, 30, 60, PROCESS.totalDays];

/** The wait, to scale: each stage is a bar that starts where the last ends. */
export function ProcessSheet() {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const up = arrive(frame, 8, 44) * (1 - ease(frame, durationInFrames - 22, durationInFrames - 2));
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end" }}>
      <div
        style={{
          position: "relative",
          height: SHEET,
          background: PALETTE.paper,
          borderRadius: "28px 28px 0 0",
          boxShadow: "0 -18px 60px rgb(12 38 48 / 0.22)",
          transform: `translateY(${(1 - up) * (SHEET + 90)}px)`,
          padding: `48px ${LEFT}px`,
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <div style={{ ...display, fontSize: 68, fontVariantNumeric: "lining-nums" }}>
            About {PROCESS.totalDays} days to a signed lease
          </div>
          <div style={{ fontSize: 34 }}>You apply before the advert closes. Then:</div>
        </div>
        <div style={{ position: "relative", marginTop: 38, height: ROW * PROCESS.stages.length }}>
          {TICKS.map((d) => (
            <div
              key={d}
              style={{
                position: "absolute",
                left: dayX(d),
                top: 0,
                height: ROW * PROCESS.stages.length + 8,
                borderLeft: `2px solid ${PALETTE.rule}`,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  left: d === PROCESS.totalDays ? undefined : -2,
                  right: d === PROCESS.totalDays ? 0 : undefined,
                  marginTop: 4,
                  fontSize: 23,
                  color: PALETTE.muted,
                  whiteSpace: "nowrap",
                }}
              >
                Day {d}
              </div>
            </div>
          ))}
          {PROCESS.stages.map((stage, i) => {
            const at = STAGE_START + i * STAGE_STEP;
            const grown = arrive(frame, at, at + 24);
            const shown = ease(frame, at + 3, at + 16);
            const width = Math.max(10, dayX(stage.days));
            // Words go after the bar, or before it when it runs to the edge.
            const before = STARTS[i] + stage.days > PROCESS.totalDays * 0.6;
            return (
              <div key={stage.id} style={{ position: "absolute", top: i * ROW + 10, left: dayX(STARTS[i]), width, height: ROW - 24 }}>
                <div
                  style={{
                    width: `${grown * 100}%`,
                    height: "100%",
                    borderRadius: 8,
                    background: PALETTE.accent,
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    top: "50%",
                    transform: "translateY(-50%)",
                    ...(before ? { right: "calc(100% + 12px)", textAlign: "right" } : { left: "calc(100% + 20px)" }),
                    whiteSpace: "nowrap",
                    opacity: shown,
                    background: PALETTE.paper,
                    padding: "2px 6px",
                  }}
                >
                  <div style={{ fontSize: 26, fontWeight: 600, lineHeight: 1.2 }}>
                    {stage.actor} <span style={{ fontWeight: 400 }}>· {stage.duration.toLowerCase()}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ ...note, position: "absolute", left: LEFT, bottom: 26, fontSize: 21, color: PALETTE.muted }}>
          {SOURCES.process}.
        </div>
      </div>
    </AbsoluteFill>
  );
}

/** The site address is an input prop, never typed in. */
export function EndWords({ siteUrl }: Pick<FilmProps, "siteUrl">) {
  return (
    <AbsoluteFill>
      <Settle at={14} style={{ position: "absolute", left: LEFT, top: 330 }}>
        <div style={{ ...display, fontSize: 150 }}>Asbonge</div>
        <div style={{ fontFamily: FONTS.letter, fontSize: 76, lineHeight: 1.1, marginTop: 20 }}>Land Locator</div>
      </Settle>
      <Settle at={22} style={{ position: "absolute", left: LEFT, top: 630, width: 470 }}>
        <div style={{ ...lead, fontSize: 44, lineHeight: 1.22 }}>Find state farmland to lease, and how to apply for it.</div>
      </Settle>
      {siteUrl && (
        <Settle at={30} style={{ position: "absolute", left: LEFT, top: 820 }}>
          <div style={{ ...lead, fontSize: 44, fontWeight: 600 }}>{siteUrl}</div>
        </Settle>
      )}
    </AbsoluteFill>
  );
}

function Settle({ at, children, style }: { at: number; children: ReactNode; style?: CSSProperties }) {
  const t = arrive(useCurrentFrame(), at, at + 26);
  return <div style={{ ...style, opacity: Math.min(1, t * 1.4), transform: `translateY(${(1 - t) * 26}px)` }}>{children}</div>;
}
