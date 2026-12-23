/**
 * What each beat says, over the land. Words come in fast and settle, and are
 * gone before the camera arrives somewhere new. Every figure is counted in
 * data.ts and carries its source and date.
 */
import { useRef, type CSSProperties, type ReactNode } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { COUNTS, COVER, FEATURED_LAYERS, LAST_CLOSED, NOTICE_PINS, NOTICE_PLACEMENT, PROCESS, SOURCES } from "./data";
import { arrive, ease } from "./shot";
import { MOVES, PIN_FALL, PINS_START, SCENES, STAGE_START, STAGE_STEP, pinLands } from "./timeline";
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
const note: CSSProperties = { fontSize: 26, lineHeight: 1.32, color: PALETTE.ink, textWrap: "pretty" };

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
      <Rise at={52} style={{ position: "absolute", left: LEFT, bottom: 60, width: 560 }}>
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
        <div style={{ ...lead, marginTop: 20, width: 500 }}>Pull them apart with a finger, in your phone’s browser. Nothing to install.</div>
      </Rise>
      <Rise at={48} style={{ position: "absolute", left: LEFT, bottom: 60, width: 560 }}>
        {COVER.map(({ name, tint }) => (
          <div key={name} style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 27, lineHeight: 1.4 }}>
            <span style={{ width: 30, height: 20, borderRadius: 4, background: tint }} />
            {name}
          </div>
        ))}
        <div style={{ ...note, fontSize: 24, marginTop: 16, width: 440 }}>
          {SOURCES.cover}. {SOURCES.boundaries}.
        </div>
      </Rise>
    </AbsoluteFill>
  );
}

export function LayerWords() {
  return (
    <AbsoluteFill>
      <Rise at={MOVES.district - SCENES.layers.from + 4} style={{ position: "absolute", left: LEFT, top: 92, width: 900 }}>
        <div style={{ ...display, fontSize: 92 }}>{FEATURED_LAYERS.name.replace(/ District$/, "")}</div>
        <div style={{ ...lead, marginTop: 14, width: 560 }}>One district of {COUNTS.districts}. Each opens into what is known about it.</div>
      </Rise>
      <Rise at={150} style={{ position: "absolute", left: LEFT, bottom: 46, width: 560 }}>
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
      <Rise at={PINS_START + PIN_FALL} style={{ position: "absolute", left: LEFT, top: 78, width: 500 }}>
        <div style={{ ...display, fontSize: 220, color: PALETTE.state, fontVariantNumeric: "lining-nums tabular-nums" }}>
          {placed}
        </div>
        <div style={{ ...lead, fontSize: 40, lineHeight: 1.2, marginTop: 4, width: 440 }}>
          of {COUNTS.notices} state farm lease adverts, pinned in {NOTICE_PINS.length} districts
        </div>
        <div style={{ fontSize: 32, lineHeight: 1.3, marginTop: 18, width: 460 }}>
          A pin marks a district, not a farm.
          <br />
          {NOTICE_PLACEMENT.awaiting > 0 &&
            `${NOTICE_PLACEMENT.awaiting} more await${NOTICE_PLACEMENT.awaiting === 1 ? "s its district" : " their districts"}.`}
          <br />
          All have closed, the last on {LAST_CLOSED}.
        </div>
      </Rise>
      <Rise at={PINS_START + 24} style={{ position: "absolute", left: LEFT, bottom: 60, width: 540 }}>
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

export function RouteWords() {
  return (
    <AbsoluteFill>
      <Rise at={30} style={{ position: "absolute", left: LEFT, top: 250, width: 860 }}>
        <div style={{ ...display, fontSize: 116, lineHeight: 1.04 }}>
          Four questions
          <br />
          find your route
        </div>
        <div style={{ ...lead, fontSize: 42, marginTop: 30, width: 640 }}>
          Your lease, your rent, your funding, and the office that takes your form.
        </div>
      </Rise>
      <Rise at={56} style={{ position: "absolute", left: LEFT, bottom: 60, width: 780 }}>
        <div style={note}>
          Example: a smallholder in the Western Cape, in their own name.
          <br />
          {SOURCES.route}.
        </div>
      </Rise>
    </AbsoluteFill>
  );
}

const SHEET = 716;
const CHART = 1920 - LEFT * 2;
const dayX = (days: number) => (days / PROCESS.totalDays) * CHART;
const STARTS = PROCESS.stages.map((_, i) => PROCESS.stages.slice(0, i).reduce((sum, s) => sum + s.days, 0));
const ROW = 91;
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
          padding: `40px ${LEFT}px`,
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <div style={{ ...display, fontSize: 68, fontVariantNumeric: "lining-nums" }}>
            About {PROCESS.totalDays} days to a signed lease
          </div>
          <div style={{ fontSize: 34 }}>You apply before the advert closes. Then:</div>
        </div>
        <div style={{ position: "relative", marginTop: 30, height: ROW * PROCESS.stages.length }}>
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
                  fontSize: 26,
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
                  <div style={{ fontSize: 33, fontWeight: 600, lineHeight: 1.12 }}>{stage.actor}</div>
                  <div style={{ fontSize: 30, lineHeight: 1.12 }}>{stage.duration.toLowerCase()}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ ...note, position: "absolute", left: LEFT, bottom: 16, fontSize: 24, color: PALETTE.muted }}>
          {SOURCES.process}.
        </div>
      </div>
    </AbsoluteFill>
  );
}

/** The site address comes from the brief, or SITE_URL. */
export function EndWords({ siteUrl }: Pick<FilmProps, "siteUrl">) {
  return (
    <AbsoluteFill>
      <Settle at={27} style={{ position: "absolute", left: LEFT, top: 236 }}>
        <div style={{ ...display, fontSize: 168 }}>Asbonge</div>
        <div style={{ fontFamily: FONTS.letter, fontSize: 82, lineHeight: 1.1, marginTop: 16 }}>Land Locator</div>
      </Settle>
      <Settle at={33} style={{ position: "absolute", left: LEFT, top: 536, width: 560 }}>
        <div style={{ ...lead, fontSize: 44, lineHeight: 1.22 }}>Find state farmland to lease, and how to apply for it.</div>
      </Settle>
      {siteUrl && (
        <Settle at={39} style={{ position: "absolute", left: LEFT, top: 706 }}>
          <div
            style={{
              fontSize: 58,
              fontWeight: 600,
              lineHeight: 1,
              whiteSpace: "nowrap",
              background: PALETTE.ink,
              color: PALETTE.paper,
              borderRadius: 16,
              padding: "26px 34px 30px",
            }}
          >
            {siteUrl}
          </div>
        </Settle>
      )}
    </AbsoluteFill>
  );
}

function Settle({ at, children, style }: { at: number; children: ReactNode; style?: CSSProperties }) {
  const t = arrive(useCurrentFrame(), at, at + 26);
  return <div style={{ ...style, opacity: Math.min(1, t * 1.4), transform: `translateY(${(1 - t) * 26}px)` }}>{children}</div>;
}
