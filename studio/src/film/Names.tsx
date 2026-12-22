/**
 * The lettering that belongs to the land: province names, the names on the
 * water, and the open stack's leader lines. Set as page text over the 3D
 * stage, so it is as sharp as print, and placed by the same camera.
 */
import * as THREE from "three";
import { AbsoluteFill } from "remotion";
import { reachOf } from "@/scene/pieces";
import { FEATURED_LAYERS, NOTICE_PINS } from "./data";
import { arrange, layerHeight, partedBy, type Land } from "./land";
import { arrive, ease, onScreen, openingAt } from "./shot";
import { SCENES, layerNamed, pinLands } from "./timeline";
import { PALETTE } from "./theme";
import { FONTS } from "../lib/fonts";

const HALO = Array.from({ length: 8 }, () => `0 0 3px ${PALETTE.landHalo}`).join(", ");
/** Gauteng is too small to hold a name the size of the others. */
const SIZE: Record<string, number> = { NC: 46, EC: 42, WC: 40, GP: 26, KZN: 32, MP: 29, NW: 36, LP: 38, FS: 40 };

/** Moved with the parted land, so each name keeps to its own piece: east and south. */
const SHIFT: Record<string, [number, number]> = { LP: [2.5, 0.5], KZN: [0.6, 0], MP: [0, -1.5], GP: [0, 0] };

/** Where the layers' tags stand, and how far apart. */
const TAG_X = 1330;
const TAG_TOP = 222;
const TAG_GAP = 176;

export function Names({ land, camera, frame }: { land: Land; camera: THREE.PerspectiveCamera; frame: number }) {
  const open = openingAt(frame);
  const { country, layers, notices, process } = SCENES;
  const named = ease(frame, country.from + 40, country.from + 66) * (1 - ease(frame, layers.from - 6, layers.from + 12));
  // The pins have the land to themselves; the water keeps its names.
  const water = Math.max(
    named,
    ease(frame, notices.from + 56, notices.from + 80) * (1 - ease(frame, process.from - 6, process.from + 14)),
  );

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
          const [x, z] = country ? partedBy(country, open.provinces) : [0, 0];
          // Parted, the provinces round them need the room for their own names.
          const crowded = country ? 1 - open.provinces : 1;
          const p = onScreen(camera, at.clone().add(new THREE.Vector3(x, country ? 4 : 0, z)));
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
                opacity: water * crowded,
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
  const gone = 1 - ease(frame, SCENES.process.from, SCENES.process.from + 16);
  if (gone <= 0) return null;
  return NOTICE_PINS.map((pin, i) => {
    const shown = arrive(frame, pinLands(i), pinLands(i) + 12);
    if (pin.ids.length < 2 || shown <= 0) return null;
    const p = onScreen(camera, land.pins[i].clone().add(new THREE.Vector3(-0.3, 4.3, 0)));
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
          // The point of this layer's edge furthest to the right on screen.
          const edge = reachOf(featured)
            .map((r) =>
              onScreen(
                camera,
                r.clone().add(featured.group.position).add(new THREE.Vector3(0, layerHeight(open.gaps, i), 0)),
              ),
            )
            .reduce((a, b) => (b.x > a.x ? b : a));
          const drawn = arrive(frame, layerNamed(i), layerNamed(i) + 22);
          const y = TAG_TOP + i * TAG_GAP + 22;
          const to = { x: edge.x + (TAG_X - 26 - edge.x) * drawn, y: edge.y + (y - edge.y) * drawn };
          return (
            <g key={layer.name} opacity={Math.min(1, drawn * 4)}>
              <line x1={edge.x} y1={edge.y} x2={to.x} y2={to.y} stroke={PALETTE.ink} strokeWidth={2.5} />
              <circle cx={edge.x} cy={edge.y} r={6.5} fill={PALETTE.paper} stroke={PALETTE.ink} strokeWidth={2.5} />
            </g>
          );
        })}
      </svg>
      {FEATURED_LAYERS.layers.map((layer, i) => {
        const shown = arrive(frame, layerNamed(i) + 9, layerNamed(i) + 30);
        return (
          <div
            key={layer.name}
            style={{
              position: "absolute",
              left: TAG_X,
              top: TAG_TOP + i * TAG_GAP,
              width: 530,
              opacity: shown * gone,
              transform: `translateX(${(1 - shown) * 22}px)`,
            }}
          >
            <div style={{ fontFamily: FONTS.letter, fontWeight: 700, fontSize: 40, lineHeight: 1.1, whiteSpace: "nowrap" }}>
              {layer.name}
              <Key of={layer.name} />
            </div>
            <div style={{ fontSize: 29, lineHeight: 1.25, marginTop: 4 }}>{layer.says}</div>
            <div style={{ fontSize: 22, marginTop: 4 }}>{layer.source}</div>
          </div>
        );
      })}
    </>
  );
}
