"use client";
import { useEffect } from "react";
import type {
  Map as LibreMap,
  GeoJSONSource,
  MapMouseEvent,
} from "maplibre-gl";
import {
  INFRA_LAYER_IDS,
  EMPTY_FEATURES,
  parseInfrastructureBounds,
  type InfrastructureKind,
} from "@/lib/infrastructure";
import {
  LOCAL_INFRASTRUCTURE_DEFS,
  addLayerDefs,
  removeLayerDefs,
} from "@/map/layers";
import { plural } from "@/lib/format";

const features = (n: number) => `${n} mapped ${plural(n, "feature")}`;

/** What the source recorded about one mapped river, dam or power line. */
export type InfrastructureFeature = Record<string, unknown> & { kind: InfrastructureKind };

export function infrastructureHit(
  map: LibreMap,
  point: MapMouseEvent["point"],
) {
  const layers = INFRA_LAYER_IDS.filter((id) => map.getLayer(id));
  return layers.length
    ? map.queryRenderedFeatures(
        [
          [point.x - 5, point.y - 5],
          [point.x + 5, point.y + 5],
        ],
        { layers },
      )[0]
    : undefined;
}

/**
 * Rivers, dams and power lines for the box on screen, once it is small
 * enough to ask for. Draws nothing itself: what is tapped is read in the
 * panel, and how the loading went is said in the map's margin.
 */
export default function InfrastructureOverlay({
  map,
  water,
  power,
  paused,
  retry,
  onSelect,
  onStatus,
}: {
  map: LibreMap;
  water: boolean;
  power: boolean;
  paused: boolean;
  retry: number;
  onSelect: (feature: InfrastructureFeature) => void;
  onStatus: (status: string) => void;
}) {
  // The layers belong to the map, not to the toggles. Keying this on `map`
  // alone means switching a layer off no longer removes and re-adds three
  // sources and three layers — that rebuild was visible as a flicker, and it
  // threw away tiles the map had already drawn. The toggles below only change
  // what data goes into them.
  useEffect(() => {
    addLayerDefs(map, LOCAL_INFRASTRUCTURE_DEFS);
    return () => {
      if (map.getStyle()) removeLayerDefs(map, LOCAL_INFRASTRUCTURE_DEFS);
    };
  }, [map]);

  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout>,
      controller: AbortController | null = null,
      generation = 0;
    const kinds: InfrastructureKind[] = ["rivers", "dams", "power"];
    const choose = (e: MapMouseEvent) => {
      const f = infrastructureHit(map, e.point);
      if (f) onSelect(f.properties as InfrastructureFeature);
    };
    map.on("click", choose);
    const refresh = () => {
      clearTimeout(timer);
      controller?.abort();
      const request = ++generation;
      const clear = () =>
        kinds.forEach((k) =>
          (map.getSource(`local-${k}`) as GeoJSONSource)?.setData(
            EMPTY_FEATURES,
          ),
        );
      if (paused) {
        clear();
        onStatus("Rivers, dams and power lines are off while saving data");
        return;
      }
      if (!water && !power) {
        clear();
        onStatus("Rivers, dams and power lines are off");
        return;
      }
      const b = map.getBounds();
      let bounds: [number, number, number, number];
      try {
        if (map.getZoom() < 11) throw new Error();
        const values = [
          Math.floor(b.getWest() * 500) / 500,
          Math.floor(b.getSouth() * 500) / 500,
          Math.ceil(b.getEast() * 500) / 500,
          Math.ceil(b.getNorth() * 500) / 500,
        ];
        bounds = parseInfrastructureBounds(values.join(","));
      } catch {
        clear();
        onStatus("Zoom in to see water and power lines");
        return;
      }
      onStatus("Loading rivers, dams and power lines…");
      timer = setTimeout(async () => {
        controller = new AbortController();
        const signal = controller.signal;
        let count = 0,
          failures = 0,
          limited = false;
        const active = kinds.filter((k) => (k === "power" ? power : water));
        await Promise.allSettled(
          active.map(async (kind) => {
            try {
              const response = await fetch(
                `/api/infrastructure?layer=${kind}&bbox=${bounds.join(",")}`,
                { signal },
              );
              const body = await response.json();
              if (!response.ok) throw new Error();
              if (stopped || request !== generation || signal.aborted) return;
              (map.getSource(`local-${kind}`) as GeoJSONSource)?.setData(
                body.data,
              );
              count += body.data.features.length;
              limited ||= body.limited;
            } catch {
              if (!signal.aborted) failures++;
            }
          }),
        );
        if (!stopped && request === generation && !signal.aborted)
          onStatus(
            failures
              ? `${features(count)} drawn. ${failures} ${plural(failures, "source")} did not answer: try again in Map layers`
              : limited
                ? `${features(count)} drawn, not all of them. Zoom in for the rest`
                : count
                  ? `${features(count)} drawn. Tap one to read it`
                  : "No rivers, dams or power lines recorded here. The sources may be incomplete",
          );
      }, 650);
    };
    map.on("moveend", refresh);
    refresh();
    return () => {
      stopped = true;
      generation++;
      clearTimeout(timer);
      controller?.abort();
      map.off("moveend", refresh);
      map.off("click", choose);
    };
  }, [map, water, power, paused, retry, onSelect, onStatus]);
  return null;
}
