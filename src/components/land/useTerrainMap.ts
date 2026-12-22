"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import * as maplibregl from "maplibre-gl";
import { FARM_NOTICES } from "@/content/farm-notices";
import { provinceBounds, type MapBounds } from "@/lib/atlas";
import { parcelBounds, parcelFor } from "@/lib/cadastre";
import { noticeInDistrict } from "@/lib/exploded-map";
import { DISTRICTS } from "@/lib/geo";
import type { MapInspection } from "@/lib/map-selection";
import { CLOSE_ENOUGH, lieOf, squareRound, type GroundReading } from "@/lib/lie";
import { heightSpacing } from "@/lib/measure";
import { MAPLIBRE_WORKER_URL } from "@/lib/maplibre-worker";
import { TERRAIN_EXAGGERATION, districtBounds, groundElevation } from "@/lib/terrain";
import { terrainBudget, type TerrainQuality } from "@/lib/terrain-quality";
import { onThemeChange, type ThemeName } from "@/lib/tokens";
import type { ProvinceCode } from "@/lib/types";
import { addMapLayers } from "@/map/layers";
import type { CameraPose } from "@/state/explorer";
import { infrastructureHit } from "@/components/InfrastructureOverlay";
import { layChart } from "./chart";
import { COUNTRY_RINGS, floodCoast, landStyle, paintSea, quietAround } from "./landStyle";
import type { OpenGround } from "./lettering";
import { markMap, type MarkActions, type MarkPlace } from "./mapMarks";

/**
 * How long the map waits for its first complete render before it says that
 * the imagery is slow. Imagery on a slow connection can take far longer than
 * this, and none of the land information depends on it.
 */
const SLOW_IMAGERY_MS = 8000;

/** What a tap on the land does: read that spot, choose its district, or measure. */
export type TapMode = "spot" | "district" | "measure";

export interface TerrainMapInput extends MarkPlace, MarkActions {
  inspection: MapInspection | null;
  tap: TapMode;
  /** Seen from straight above, with the terrain off. */
  flat: boolean;
  onInspect: (point: MapInspection) => void;
  /** The ground at the chosen spot, said again as finer heights arrive. */
  onGround: (ground: GroundReading) => void;
  onCamera: (pose: CameraPose) => void;
  initialCamera: CameraPose | null;
}

export const stillness = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A slow or metered connection starts on the light, flat map. */
export function startingQuality(): TerrainQuality {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return connection?.saveData || connection?.effectiveType === "2g" ? "economy" : "balanced";
}

/**
 * The pose a link arrived with opens the first map only. Coming back from
 * the model later, the reader wants the place they have chosen since.
 */
let spentPose: CameraPose | null = null;

/**
 * The real height of a spot. MapLibre answers 0 for ground it has no
 * elevation tile for, and a depth for the sea floor; neither is a height
 * of land, so both read as unknown.
 */
export function heightAt(map: maplibregl.Map, at: maplibregl.LngLatLike): number | null {
  return groundElevation(drawnHeight(map, at));
}

/** The same, not rounded: a slope taken from whole metres comes out in steps. */
export function exactHeightAt(map: maplibregl.Map, at: maplibregl.LngLatLike): number | null {
  const drawn = drawnHeight(map, at);
  return drawn === null ? null : drawn / TERRAIN_EXAGGERATION;
}

/**
 * Calls `read` whenever the map may hold new heights. The map is not idle
 * while any imagery is still on its way, and heights need not wait for that.
 */
export function watchHeights(map: maplibregl.Map, read: () => void): () => void {
  const arrived = (event: { sourceId?: string }) => {
    if (event.sourceId === "elevation" && map.isSourceLoaded("elevation")) read();
  };
  map.on("idle", read);
  map.on("sourcedata", arrived);
  return () => {
    map.off("idle", read);
    map.off("sourcedata", arrived);
  };
}

function drawnHeight(map: maplibregl.Map, at: maplibregl.LngLatLike): number | null {
  const drawn = map.queryTerrainElevation(at);
  return drawn && drawn > 0 ? drawn : null;
}

/** The part of the map that no plate, sheet or strip lies over. */
function openGround(host: HTMLElement): OpenGround {
  const view = host.closest(".land-view");
  const size = (selector: string) => {
    const el = view?.querySelector<HTMLElement>(selector);
    return { width: el?.offsetWidth ?? 0, height: el?.offsetHeight ?? 0 };
  };
  const { clientWidth: width, clientHeight: height } = host;
  const place = size(".land-place");
  const panel = size(".panel");
  const beside = place.height > height / 2;
  const sheet = panel.width > width * 0.9;
  return {
    left: beside ? place.width : 0,
    top: beside ? 0 : place.height,
    right: width - (sheet ? 0 : panel.width) - size(".map-tools").width,
    // The margin rides on top of a sheet.
    bottom: height - (sheet ? panel.height : 0) - size(".map-margin").height,
  };
}

/**
 * The MapLibre map's life: made once, framed on the chosen place, taken down
 * with the view. Everything the map calls back into is read through a ref,
 * so a new render never rebuilds it.
 */
export function useTerrainMap(
  host: RefObject<HTMLDivElement | null>,
  quality: TerrainQuality,
  input: TerrainMapInput,
) {
  const map = useRef<maplibregl.Map | null>(null);
  const marks = useRef<ReturnType<typeof markMap> | null>(null);
  const latest = useRef(input);
  latest.current = input;
  const [loaded, setLoaded] = useState(false);
  /** The painted land has arrived, so there is something to look at. */
  const [painted, setPainted] = useState(false);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tileError, setTileError] = useState(false);
  const [demError, setDemError] = useState(false);
  const [aerialState, setAerialState] = useState<"loading" | "ready" | "error">("loading");
  const { province, district, notice, inspection, flat } = input;

  // Whether the view is still the one the map chose. Once the reader has
  // moved it, a panel opening or closing leaves it where they put it.
  const framed = useRef(false);
  const release = useCallback(() => {
    framed.current = false;
  }, []);

  const frame = useCallback(
    (duration = 1400, arriving = false) => {
      const instance = map.current;
      if (!instance || !host.current) return;
      framed.current = true;
      const at = latest.current;
      const ground = openGround(host.current);
      const { clientWidth: width, clientHeight: height } = host.current;
      const time = stillness() ? 0 : duration;
      const tilt = (pitch: number) => (at.flat ? 0 : pitch);
      const parcel = at.notice && parcelBounds(at.notice.id);
      const within =
        at.notice && DISTRICTS.find((d) => at.notice && noticeInDistrict(at.notice, d));
      const bounds: MapBounds | null = parcel
        ? parcel
        : within
          ? districtBounds(within.province, within.id)
          : at.province && at.district
            ? districtBounds(at.province, at.district)
            : null;
      if (arriving && !bounds && !at.province && at.inspection) {
        instance.easeTo({
          center: at.inspection.coordinates,
          zoom: Math.max(8, instance.getZoom()),
          pitch: tilt(40),
          offset: [
            (ground.left + ground.right - width) / 2,
            (ground.top + ground.bottom - height) / 2,
          ],
          duration: time,
        });
        return;
      }
      const lean = bounds || at.province ? 0.1 : 0;
      // Room for the names at the sides; the tilt already leaves some above.
      const side = Math.min(40, (ground.right - ground.left) * 0.04);
      instance.fitBounds(bounds ?? provinceBounds(at.province), {
        padding: {
          left: ground.left + side,
          top: ground.top + 8,
          right: width - ground.right + side,
          // Tilted land leans away, which leaves the space at the top.
          bottom: height - ground.bottom + 8 + (at.flat ? 0 : (ground.bottom - ground.top) * lean),
        },
        // North stays up, so the land matches any other map a reader holds.
        bearing: 0,
        pitch: tilt(bounds ? 45 : at.province ? 40 : 25),
        maxZoom: parcel ? 14.5 : 11,
        duration: time,
      });
    },
    [host],
  );

  const refit = useCallback(() => {
    if (framed.current) frame(500);
  }, [frame]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const budget = terrainBudget(startingQuality(), el.clientWidth, devicePixelRatio);
    // A shared land link carries its pose, and the map has to open there
    // rather than flying from the default — a fly would leave the sharer's
    // framing only after a second of animation.
    const asked = latest.current.initialCamera;
    const pose = asked && asked !== spentPose ? asked : null;
    // The bundler rewrites import.meta.url to a file:// path, so MapLibre
    // cannot find its own worker; point it at the copy in public/ or every
    // GeoJSON source stays pending and the vector layers never draw.
    maplibregl.setWorkerUrl(MAPLIBRE_WORKER_URL);
    let instance: maplibregl.Map;
    try {
      instance = new maplibregl.Map({
        container: el,
        center: pose ? [pose.lng, pose.lat] : [25, -29],
        zoom: pose?.zoom ?? 5,
        pitch: pose?.pitch ?? 0,
        bearing: pose?.bearing ?? 0,
        maxPitch: budget.maxPitch,
        pixelRatio: budget.pixelRatio,
        maxTileCacheSize: budget.tileCache,
        minZoom: 3,
        maxZoom: 19,
        maxBounds: [
          // Wide of the country, so it can sit clear of the plates.
          [-15, -55],
          [65, 5],
        ],
        renderWorldCopies: false,
        // The credits are lettered in the map's margin instead.
        attributionControl: false,
        canvasContextAttributes: { antialias: false },
        style: landStyle(),
      });
    } catch {
      setFailed(true);
      return;
    }
    map.current = instance;
    instance.on("error", (event) => {
      if (!("sourceId" in event)) return;
      if (event.sourceId === "aerial") setAerialState("error");
      if (event.sourceId === "elevation") setDemError(true);
      if (event.sourceId === "satellite" || event.sourceId === "relief") setTileError(true);
    });
    instance.on("sourcedata", (event) => {
      if (event.sourceId === "skin" && instance.isSourceLoaded("skin")) setPainted(true);
      if (event.sourceId === "aerial" && instance.isSourceLoaded("aerial"))
        setAerialState((was) => (was === "error" ? was : "ready"));
    });

    let arranging = 0;
    const arrange = () => {
      arranging ||= requestAnimationFrame(() => {
        arranging = 0;
        // A frame can be waiting when the map is torn down.
        if (map.current === instance) marks.current?.arrange();
      });
    };
    instance.on("move", arrange);
    instance.on("resize", arrange);
    instance.on("movestart", (event) => {
      if (event.originalEvent) release();
    });
    // The pose after a move is the shareable one. Reported on moveend only:
    // during a drag it changes every frame.
    instance.on("moveend", () => {
      marks.current?.refresh();
      const { lng, lat } = instance.getCenter();
      latest.current.onCamera({
        lng,
        lat,
        zoom: instance.getZoom(),
        bearing: instance.getBearing(),
        pitch: instance.getPitch(),
      });
    });

    // MapLibre's load event waits for the first visually complete render, and
    // with it for imagery from another host. Nothing here needs that: the
    // land's own surface ships with the site, so the map is set up as soon as
    // its style is, and the imagery arrives on top.
    let ready = false;
    let stopTheme = () => {};
    const setup = () => {
      if (ready) return;
      ready = true;
      instance.setSourceTileLodParams(4, 2);
      if (budget.terrain)
        instance.setTerrain({ source: "elevation", exaggeration: TERRAIN_EXAGGERATION });
      const chart = (theme: ThemeName) => {
        el.dataset.chart = theme;
        void layChart(instance, theme, COUNTRY_RINGS);
      };
      stopTheme = onThemeChange((theme) => {
        paintSea(instance);
        chart(theme);
      });
      paintSea(instance);
      // Everything about the land comes from the registry (P1.5): no inline
      // addSource or addLayer in components.
      addMapLayers(instance);
      floodCoast(instance);
      chart(document.documentElement.classList.contains("dark") ? "dark" : "light");
      instance.on("click", (event) => {
        // The measuring panel takes the taps while it is open.
        if (latest.current.tap === "measure") return;
        // The infrastructure layer answers its own taps.
        if (infrastructureHit(instance, event.point)) return;
        const hit = (layer: string) =>
          instance.queryRenderedFeatures(event.point, { layers: [layer] })[0]?.properties;
        const farm = hit("notice-parcel-fill");
        const advert = farm && FARM_NOTICES.find((n) => n.id === farm.noticeId);
        if (advert) return latest.current.onNotice(advert);
        const code = hit("province-fill")?.code as ProvinceCode | undefined;
        if (!code) return;
        if (latest.current.tap === "spot") {
          latest.current.onInspect({
            coordinates: [event.lngLat.lng, event.lngLat.lat],
            elevation: heightAt(instance, event.lngLat),
          });
          return;
        }
        const id = hit("district-fill")?.id as string | undefined;
        if (id) latest.current.onDistrict(id);
        else if (code !== latest.current.province) latest.current.onProvince(code);
      });
      marks.current = markMap(
        instance,
        {
          onProvince: (code) => latest.current.onProvince(code),
          onDistrict: (id) => latest.current.onDistrict(id),
          onNotice: (item) => latest.current.onNotice(item),
          onPin: (shape, notices) => latest.current.onPin(shape, notices),
        },
        () => openGround(el),
      );
      if (pose) spentPose = pose;
      else frame(0, true);
      setLoaded(true);
    };
    instance.once("style.load", setup);
    const watchdog = window.setTimeout(() => {
      setPainted(true);
      setSlow(true);
    }, SLOW_IMAGERY_MS);
    instance.once("load", () => {
      window.clearTimeout(watchdog);
      setPainted(true);
    });
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(el);
    return () => {
      window.clearTimeout(watchdog);
      cancelAnimationFrame(arranging);
      observer.disconnect();
      stopTheme();
      marks.current?.remove();
      marks.current = null;
      instance.remove();
      map.current = null;
      setLoaded(false);
      setPainted(false);
    };
  }, [host, frame, release]);

  // Slow is only worth saying until the picture arrives.
  useEffect(() => {
    const instance = map.current;
    if (!slow || !loaded || !instance) return;
    const settle = () => setSlow(false);
    instance.once("idle", settle);
    return () => {
      instance.off("idle", settle);
    };
  }, [slow, loaded]);

  useEffect(() => {
    const instance = map.current;
    if (!loaded || !instance || !host.current) return;
    const budget = terrainBudget(quality, host.current.clientWidth, devicePixelRatio);
    instance.setPixelRatio(budget.pixelRatio);
    instance.setMaxPitch(budget.maxPitch);
    instance.setTerrain(flat ? null : { source: "elevation", exaggeration: TERRAIN_EXAGGERATION });
    if (flat) instance.jumpTo({ pitch: 0 });
  }, [quality, flat, loaded, host]);

  useEffect(() => {
    const instance = map.current;
    if (!loaded || !instance) return;
    const ofProvince: maplibregl.FilterSpecification = ["==", ["get", "province"], province ?? ""];
    instance.setFilter("province-focus", ["==", ["get", "code"], province ?? ""]);
    instance.setFilter("district-fill", ofProvince);
    instance.setFilter("district-borders", ofProvince);
    instance.setFilter("district-focus", ["==", ["get", "id"], district ?? ""]);
    quietAround(instance, province);
    marks.current?.show({ province, district, notice });
  }, [loaded, province, district, notice]);

  // A new place is framed; the first is already in view.
  const placed = useRef(false);
  useEffect(() => {
    if (!loaded) {
      placed.current = false;
      return;
    }
    if (placed.current) frame();
    placed.current = true;
  }, [loaded, province, district, notice, frame]);

  // MapLibre moves the camera as if the ground were where it last stood, and
  // at first that is sea level. The heights load after that, and the land
  // rises out from under the camera: a farm at 600 m slid off the top of the
  // screen. Aiming at the ground itself puts the place back where it was
  // framed. A reader who has moved the map since keeps their own view.
  useEffect(() => {
    const instance = map.current;
    if (!loaded || !instance || flat) return;
    let aiming = false;
    const aim = () => {
      if (aiming || !framed.current || instance.isMoving() || !instance.getTerrain()) return;
      const ground = drawnHeight(instance, instance.getCenter());
      if (ground === null || Math.abs(ground - instance.getCenterElevation()) < 1) return;
      // Aiming is a move too, and says so when it ends.
      aiming = true;
      instance.setCenterElevation(ground);
      aiming = false;
    };
    aim();
    const stop = watchHeights(instance, aim);
    instance.on("moveend", aim);
    return () => {
      stop();
      instance.off("moveend", aim);
    };
  }, [loaded, flat]);

  // The chosen spot's height and slope, however it was chosen. The map goes
  // idle after every redraw, so only a changed answer is passed on.
  useEffect(() => {
    const instance = map.current;
    if (!loaded || !instance || !inspection) return;
    const at = inspection.coordinates;
    let said = "";
    const read = () => {
      if (!instance.getTerrain()) return;
      const height = heightAt(instance, at);
      if (height === null) return;
      const spacing = heightSpacing(instance.getZoom(), at[1]);
      const lie =
        spacing > CLOSE_ENOUGH
          ? null
          : lieOf(squareRound(at, spacing).map((p) => exactHeightAt(instance, p)), spacing);
      const now = `${height} ${lie?.slope.toFixed(1)} ${lie?.faces} ${lie && Math.round(lie.spacing)}`;
      if (now === said) return;
      said = now;
      latest.current.onGround({ at, elevation: height, lie });
    };
    read();
    return watchHeights(instance, read);
  }, [loaded, inspection, flat]);

  // The inspected spot carries its own mark, and is never left under a plate.
  useEffect(() => {
    const instance = map.current;
    if (!loaded || !instance || !inspection || !host.current) return;
    // A matched farm has its own pin, and an advert is framed as a place.
    if (notice && parcelFor(notice.id)) return;
    const element = document.createElement("div");
    element.className = "inspection-pin";
    element.setAttribute("role", "img");
    const marker = new maplibregl.Marker({ element, opacityWhenCovered: "1" })
      .setLngLat(inspection.coordinates)
      .addTo(instance);
    // After addTo, which names every marker "Map marker".
    element.setAttribute("aria-label", "Selected point");
    const ground = openGround(host.current);
    const { x, y } = instance.project(inspection.coordinates);
    const covered =
      x < ground.left + 24 || x > ground.right - 24 || y < ground.top + 24 || y > ground.bottom - 24;
    if (covered && !notice)
      instance.easeTo({
        center: inspection.coordinates,
        offset: [
          (ground.left + ground.right - host.current.clientWidth) / 2,
          (ground.top + ground.bottom - host.current.clientHeight) / 2,
        ],
        duration: stillness() ? 0 : 500,
      });
    return () => {
      marker.remove();
    };
  }, [loaded, inspection, notice, host]);

  return {
    map,
    loaded,
    painted,
    slow,
    failed,
    tileError,
    demError,
    aerialState,
    setAerialState,
    frame,
    refit,
    release,
  };
}
