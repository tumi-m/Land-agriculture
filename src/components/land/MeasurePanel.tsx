"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, Map as LibreMap, MapMouseEvent } from "maplibre-gl";
import Panel from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { SourceNote } from "@/components/ui/SourceNote";
import { elevationAt, loadDem, type Dem } from "@/lib/dem";
import { group } from "@/lib/format";
import {
  areaText,
  aroundMetres,
  crosses,
  heightSpacing,
  hectaresInside,
  lengthText,
  lineMetres,
  readProfile,
  samplesAlong,
  type LonLat,
  type Sample,
} from "@/lib/measure";
import { MEASURE_DEF, addLayerDefs, removeLayerDefs } from "@/map/layers";
import ProfileChart from "./ProfileChart";
import { exactHeightAt, watchHeights } from "./useTerrainMap";

type Shape = "line" | "field";
/** More than this and a slip of the finger is likelier than a boundary. */
const MOST_POINTS = 80;
/** How far apart the heights are in the grid that ships with the site, in metres. */
const GRID_SPACING = 2300;

interface Ground {
  samples: Sample[];
  heights: (number | null)[];
  from: "tiles" | "grid";
  spacing: number;
}

const sameGround = (a: Ground | null, b: Ground) =>
  a?.from === b.from &&
  a.heights.length === b.heights.length &&
  a.heights.every((h, i) => h === b.heights[i]);

const pointFeature = (at: LonLat, properties = {}): GeoJSON.Feature => ({
  type: "Feature",
  properties,
  geometry: { type: "Point", coordinates: at },
});

/**
 * Measuring by tapping the land: a line and how it climbs, or a field and how
 * much it holds. While this is open a tap adds a point and nothing else.
 */
export default function MeasurePanel({ map, onClose }: { map: LibreMap; onClose: () => void }) {
  const [shape, setShape] = useState<Shape>("line");
  const [points, setPoints] = useState<LonLat[]>([]);
  const [ground, setGround] = useState<Ground | null>(null);
  const [walked, setWalked] = useState<number | null>(null);
  const grid = useRef<Dem | null>(null);
  const full = points.length >= MOST_POINTS;

  const add = (at: LonLat) => setPoints((was) => (was.length < MOST_POINTS ? [...was, at] : was));

  useEffect(() => {
    addLayerDefs(map, [MEASURE_DEF]);
    const tap = (event: MapMouseEvent) => add([event.lngLat.lng, event.lngLat.lat]);
    map.on("click", tap);
    // Two quick points are two points, not a zoom.
    map.doubleClickZoom.disable();
    return () => {
      map.off("click", tap);
      map.doubleClickZoom.enable();
      if (map.getStyle()) removeLayerDefs(map, [MEASURE_DEF]);
    };
  }, [map]);

  // The heights under a line: the map's own where it has them all, and the
  // coarse grid that ships with the site for the whole line where it does not.
  useEffect(() => {
    setWalked(null);
    if (shape !== "line" || points.length < 2) return setGround(null);
    let stopped = false;
    // The map goes idle after every redraw, so the same answer changes nothing.
    const keep = (next: Ground) => setGround((was) => (sameGround(was, next) ? was : next));
    const read = () => {
      const spacing = heightSpacing(map.getZoom(), points[0][1]);
      const fine = samplesAlong(points, spacing);
      const heights = map.getTerrain() ? fine.map((s) => exactHeightAt(map, s.at)) : [];
      if (heights.length && heights.every((h) => h !== null))
        return keep({ samples: fine, heights, from: "tiles", spacing });
      const dem = grid.current;
      if (!dem) return;
      const coarse = samplesAlong(points, GRID_SPACING);
      keep({
        samples: coarse,
        heights: coarse.map((s) => elevationAt(dem, ...s.at) || null),
        from: "grid",
        spacing: GRID_SPACING,
      });
    };
    read();
    void loadDem().then((dem) => {
      grid.current = dem;
      if (!stopped) read();
    });
    const unwatch = watchHeights(map, read);
    return () => {
      stopped = true;
      unwatch();
    };
  }, [map, shape, points]);

  const here = walked !== null && ground ? ground.samples[Math.min(walked, ground.samples.length - 1)] : null;
  useEffect(() => {
    const closed = shape === "field" && points.length > 2;
    const drawn: GeoJSON.Feature[] = [
      ...(closed
        ? [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...points, points[0]]] } } as GeoJSON.Feature]
        : []),
      ...(points.length > 1
        ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: closed ? [...points, points[0]] : points } } as GeoJSON.Feature]
        : []),
      ...points.map((p) => pointFeature(p)),
      ...(here ? [pointFeature(here.at, { here: true })] : []),
    ];
    map.getSource<GeoJSONSource>("measure")?.setData({ type: "FeatureCollection", features: drawn });
  }, [map, shape, points, here]);

  const profile = useMemo(() => ground && readProfile(ground.samples, ground.heights), [ground]);
  const area = shape === "field" ? hectaresInside(points) : null;
  const tangled = shape === "field" && points.length > 3 && crosses(points);
  const length = shape === "field" ? aroundMetres(points) : lineMetres(points);

  return (
    <Panel id="measure-panel" title="Measure" closeLabel="Close measuring" onClose={onClose}>
      <Segmented
        label="What to measure"
        options={[
          { id: "line", label: "A line" },
          { id: "field", label: "A field" },
        ]}
        value={shape}
        onChange={setShape}
      />
      <div className="measure-says" aria-live="polite">
        {area !== null && <p className="measure-figure num">{areaText(area)}</p>}
        {shape === "line" && points.length > 1 && <p className="measure-figure num">{lengthText(length)}</p>}
        <p>
          {tangled
            ? "The boundary crosses itself, so it holds no single area. Take back a point and go round in order."
            : area !== null
              ? `${lengthText(length)} round the outside, ${points.length} corners.`
              : full
                ? `That is ${MOST_POINTS} points, the most one measurement holds.`
                : shape === "field"
                  ? points.length
                    ? "Keep going round. Three corners make a field."
                    : "Tap each corner of the field, in order."
                  : points.length > 1
                    ? "Tap again to carry on."
                    : points.length
                      ? "Now tap where it ends."
                      : "Tap where the line starts."}
        </p>
      </div>
      <p className="panel-actions">
        <button type="button" className="btn" disabled={!points.length} onClick={() => setPoints(points.slice(0, -1))}>
          Take back a point
        </button>
        <button type="button" className="btn" disabled={!points.length} onClick={() => setPoints([])}>
          Clear
        </button>
        <button
          type="button"
          className="btn measure-middle"
          disabled={full}
          onClick={() => {
            const { lng, lat } = map.getCenter();
            add([lng, lat]);
          }}
        >
          Add the middle of the map
        </button>
      </p>
      {ground && (
        <section>
          <h3>How the ground runs</h3>
          {profile ? (
            <>
              <ProfileChart
                samples={ground.samples}
                heights={ground.heights as number[]}
                at={walked}
                onAt={setWalked}
              />
              <dl className="measure-facts">
                {(
                  [
                    ["Lowest", `${group(profile.lowest)} m`],
                    ["Highest", `${group(profile.highest)} m`],
                    ["Uphill in all", `${group(profile.climb)} m`],
                    ["Steepest stretch", `${profile.steepest < 10 ? profile.steepest.toFixed(1) : group(profile.steepest)}%`],
                  ] as const
                ).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd className="num">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p>
              {ground.samples.length < 3
                ? ground.from === "grid"
                  ? "This line is shorter than the heights here can show. Tilt the map and zoom in for finer ones."
                  : "This line is too short to show a slope at this zoom. Zoom in for finer heights."
                : "Some of this line has no height recorded, so no profile is drawn."}
            </p>
          )}
          <SourceNote
            source="Heights: Mapzen, USGS and SRTM"
            resolution={`one about every ${lengthText(Number(ground.spacing.toPrecision(2)))}`}
            date="SRTM flown in 2000"
            note={ground.spacing > 60 ? "A hill narrower than that does not show" : undefined}
          />
        </section>
      )}
      <p className="care">
        Good enough to plan with. A farm’s legal boundary and size are on its Surveyor-General
        diagram, not here.
      </p>
    </Panel>
  );
}
