/**
 * The lettering that belongs to the land: province names, the names on the
 * water, and the open stack's leader lines. Set as page text over the 3D
 * stage, so it is as sharp as print, and placed by the same camera.
 */
import * as THREE from "three";
import { AbsoluteFill } from "remotion";
import { edgeAt, reachOf } from "@/scene/pieces";
import { FEATURED_LAYERS, NOTICE_PINS } from "./data";
import { arrange, partedBy, type Land } from "./land";
import { arrive, ease, onScreen, openingAt } from "./shot";
import { SCENES, layerNamed, pinLands } from "./timeline";
import { PALETTE } from "./theme";
import { FONTS } from "../lib/fonts";

const HALO = Array.from({ length: 8 }, () => `0 0 3px ${PALETTE.landHalo}`).join(", ");
/** Gauteng is too small to hold a name the size of the others. */
const SIZE: Record<string, number> = { NC: 38, EC: 33, WC: 31, GP: 21, KZN: 23, MP: 21, NW: 28, LP: 31, FS: 31 };

/** Moved with the parted land, so each name keeps to its own piece: east and south. */
const SHIFT: Record<string, [number, number]> = { LP: [2.5, 0.5], KZN: [-0.6, -3.2], MP: [1.8, -1.2], GP: [-0.9, -1.4], NW: [1.4, 0.4], EC: [1.6, 0], WC: [-0.6, 0] };

/** Where the layers' tags stand, and how far apart. */
const TAG_X = 96;
const TAG_WIDTH = 470;
/** Where each leader leaves its heading: just past the last word on that line. */
const TAG_ENDS = [298, 450, 416, 285];
const TAG_TOP = 352;
const TAG_GAP = 146;

export function Names({ land, camera, frame }: { land: Land; camera: THREE.PerspectiveCamera; frame: number }) {
  const open = openingAt(frame);
  const { country, layers, notices, route } = SCENES;
  const named = ease(frame, country.from + 40, country.from + 66) * (1 - ease(frame, layers.from - 6, layers.from + 12));
  // The pins have the land to themselves; the water keeps its names.
  const pinned = ease(frame, notices.from + 56, notices.from + 80) * (1 - ease(frame, route.from - 6, route.from + 14));
  const water = Math.max(named, pinned);

  return (
    <AbsoluteFill>
      {named > 0 &&
        land.names.map(({ code, name, at }) => {
          const piece = land.provinces.find((p) => p.id === code)!;
          const [x, z] = partedBy(piece, open.provinces);
          const [east, south] = SHIFT[code] ?? [0, 0];
          const p = onScreen(camera, at.clone().add(new THREE.Vector3(x + east, 0, z + south)));
          return (
            <div
              key={code}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`,
                fontFamily: FONTS.letter,
                fontWeight: 700,
                fontSize: SIZE[code],
                whiteSpace: "pre",
                lineHeight: 0.95,
                textAlign: "center",
                color: PALETTE.landInk,
                textShadow: HALO,
                opacity: named,
              }}
            >
              {name.replace("KwaZulu-", "KwaZulu-\n")}
            </div>
          );
        })}
      {water > 0 &&
        land.sea.map(({ name, at }) => {
          const country = land.next.find((p) => p.id === name.toLowerCase());
          // They keep quiet until the provinces are home again.
          const shown = country ? pinned : water;
          // Once the land has closed there is room for the Indian Ocean nearer to it, clear of the phone.
          const nearer = name === "Indian Ocean" && pinned > 0 ? -13 : 0;
          const p = onScreen(camera, at.clone().setY(country ? 4 : 0).add(new THREE.Vector3(nearer, 0, 0)));
          return (
            <div
              key={name}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`,
                fontFamily: FONTS.letter,
                fontStyle: "italic",
                fontSize: name === "Eswatini" ? 21 : 31,
                letterSpacing: name === "Eswatini" ? 0 : 1,
                textAlign: "center",
                width: name.includes("Ocean") ? 130 : 200,
                lineHeight: 1.05,
                color: PALETTE.seaInk,
                opacity: shown,
              }}
            >
              {name}
            </div>
          );
        })}
      <PinCounts land={land} camera={camera} frame={frame} />
      <LayerTags land={land} camera={camera} frame={frame} />
    </AbsoluteFill>
  );
}

/** A pin that stands for more than one advert says how many. */
function PinCounts({ land, camera, frame }: { land: Land; camera: THREE.PerspectiveCamera; frame: number }) {
  const gone = 1 - ease(frame, SCENES.route.from - 6, SCENES.route.from + 14);
  if (gone <= 0) return null;
  return NOTICE_PINS.map((pin, i) => {
    const shown = arrive(frame, pinLands(i), pinLands(i) + 12);
    if (pin.ids.length < 2 || shown <= 0) return null;
    const p = onScreen(camera, land.pins[i].clone().add(new THREE.Vector3(-0.2, 3.2, 0)));
    return (
      <div
        key={pin.district}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          transform: `translate(${p.x + 16}px, ${p.y}px) translateY(-50%)`,
          fontSize: 28,
          fontWeight: 600,
          lineHeight: 1,
          color: PALETTE.landInk,
          textShadow: HALO,
          opacity: shown * gone,
        }}
      >
        {pin.ids.length}
      </div>
    );
  });
}

/** Which way a layer's colours run, beside its name. */
function Key({ of }: { of: string }) {
  const key = FEATURED_LAYERS.keys[of];
  if (!key) return null;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 9, marginLeft: 22, fontFamily: FONTS.ui, fontWeight: 400, fontSize: 22, verticalAlign: "middle" }}>
      {key.low}
      <span style={{ width: 120, height: 14, borderRadius: 3, background: `linear-gradient(90deg, ${key.ramp.join(", ")})` }} />
      {key.high}
    </span>
  );
}

function LayerTags({ land, camera, frame }: { land: Land; camera: THREE.PerspectiveCamera; frame: number }) {
  const gone = 1 - ease(frame, SCENES.notices.from - 26, SCENES.notices.from - 10);
  if (frame < layerNamed(0) || gone <= 0) return null;
  const open = openingAt(frame);
  arrange(land, open);
  const { featured } = land;
  return (
    <>
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, opacity: gone }}>
        {FEATURED_LAYERS.layers.map((layer, i) => {
          // The point of this layer's cut edge furthest to the left on screen.
          // State land has something to point at: its advert's pin.
          const edge =
            i === 3
              ? onScreen(camera, featured.group.position.clone().add(land.register))
              : reachOf(featured)
                  .map((r) => onScreen(camera, edgeAt(featured, i, r)))
                  .reduce((a, b) => (b.x < a.x ? b : a));
          const drawn = arrive(frame, layerNamed(i) + 6, layerNamed(i) + 30);
          const y = TAG_TOP + i * TAG_GAP + 21;
          // From the heading along its own line, then down to the layer.
          const bend = TAG_X + TAG_WIDTH;
          const level = Math.min(1, drawn * 2);
          const falling = Math.max(0, drawn * 2 - 1);
          const start = TAG_ENDS[i];
          const path = `M${start} ${y}H${start + (bend - start) * level}l${(edge.x - bend) * falling} ${(edge.y - y) * falling}`;
          return (
            <g key={layer.name} opacity={Math.min(1, drawn * 4)}>
              <path d={path} fill="none" stroke={PALETTE.ink} strokeWidth={2.5} strokeLinejoin="round" />
              <circle cx={edge.x} cy={edge.y} r={6.5 * falling} fill={PALETTE.paper} stroke={PALETTE.ink} strokeWidth={2.5} />
            </g>
          );
        })}
      </svg>
      {FEATURED_LAYERS.layers.map((layer, i) => {
        const shown = arrive(frame, layerNamed(i), layerNamed(i) + 18);
        return (
          <div
            key={layer.name}
            style={{
              position: "absolute",
              left: TAG_X,
              top: TAG_TOP + i * TAG_GAP,
              width: TAG_WIDTH,
              opacity: shown * gone,
              transform: `translateX(${(shown - 1) * 22}px)`,
            }}
          >
            <div style={{ fontFamily: FONTS.letter, fontWeight: 700, fontSize: 38, lineHeight: 1.1, whiteSpace: "nowrap" }}>
              {layer.name}
              <Key of={layer.name} />
            </div>
            <div style={{ fontSize: 31, lineHeight: 1.18, marginTop: 2 }}>{layer.says}</div>
            <div style={{ fontSize: 24, lineHeight: 1.2, marginTop: 1 }}>{layer.source}</div>
          </div>
        );
      })}
    </>
  );
}
