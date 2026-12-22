"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { FARM_NOTICES, type FarmNotice } from "@/content/farm-notices";
import { PROVINCES } from "@/content/provinces";
import { LAYERS, SCENE } from "@/design/ramps";
import { noticesForDistrict } from "@/lib/exploded-map";
import { DISTRICTS_BY_PROVINCE, type DistrictShape } from "@/lib/geo";
import type { GroundReading } from "@/lib/lie";
import type { MapInspection } from "@/lib/map-selection";
import type { Listing, ProvinceCode } from "@/lib/types";
import { useExplorer, type CameraPose } from "@/state/explorer";
import AtlasMap from "@/components/AtlasMap";
import GovernmentNotices from "@/components/GovernmentNotices";
import type { InfrastructureFeature } from "@/components/InfrastructureOverlay";
import LandDossier from "@/components/LandDossier";
import ProvincePanel from "@/components/ProvincePanel";
import Panel from "@/components/ui/Panel";
import InfrastructurePanel from "./InfrastructurePanel";
import LandPlace from "./LandPlace";

export interface LandViewProps {
  province: ProvinceCode | null;
  district: string | null;
  /** The advert being read, and the point on the ground being inspected. */
  notice: FarmNotice | null;
  inspection: MapInspection | null;
  /** The pose a shared link arrived with. Read once. */
  initialCamera: CameraPose | null;
  onCamera: (pose: CameraPose) => void;
  onProvince: (code: ProvinceCode | null) => void;
  onDistrict: (id: string | null) => void;
  onNotice: (notice: FarmNotice) => void;
  onInspect: (point: MapInspection) => void;
  onSources: () => void;
  onOffices: () => void;
  /** The map could not start: show the figures instead. */
  onFallback: () => void;
  adverts: Listing[];
  hasFeed: boolean;
}

/** How many plates fit beside the land: two, one, or a sheet over its foot. */
type Room = "two" | "one" | "sheet";
const TWO = "(min-width: 1360px)";
const ONE = "(min-width: 901px)";
const watchRoom = (change: () => void) => {
  const queries = [TWO, ONE].map((q) => window.matchMedia(q));
  queries.forEach((q) => q.addEventListener("change", change));
  return () => queries.forEach((q) => q.removeEventListener("change", change));
};
const readRoom = (): Room =>
  window.matchMedia(TWO).matches ? "two" : window.matchMedia(ONE).matches ? "one" : "sheet";

/** What the reader has asked for over the place itself. */
type Asked = "adverts" | "province" | null;

/**
 * The Land view: the real land edge to edge, the place and its adverts on the
 * left, and one panel for whatever is being read. On a small screen that
 * panel is the only sheet, and the adverts open in it too.
 */
export default function LandView(props: LandViewProps) {
  const { province, notice, inspection, onProvince, onDistrict, onNotice } = props;
  const room = useSyncExternalStore(watchRoom, readRoom, (): Room => "two");
  const title = useRef<HTMLHeadingElement>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [ground, setGround] = useState<GroundReading | null>(null);
  const [feature, setFeature] = useState<InfrastructureFeature | null>(null);
  const [asked, setAsked] = useState<Asked>(null);

  // Reading an advert or a spot does not mean leaving the district it was
  // chosen from: the title, the list and the camera all stay there.
  const held = useRef<string | null>(null);
  const reading = !!notice || !!inspection;
  if (!reading) held.current = props.district;
  const district =
    props.district ??
    (reading &&
    province &&
    DISTRICTS_BY_PROVINCE[province].some((d) => d.id === held.current) &&
    (!notice || noticesForDistrict(province, held.current!).includes(notice))
      ? held.current
      : null);

  const notices = useMemo(
    () =>
      province && district
        ? noticesForDistrict(province, district)
        : FARM_NOTICES.filter((n) => !province || n.province === province),
    [province, district],
  );

  // Something new to read replaces what was open over the land. A pin's
  // adverts are asked for together with its place, so they survive the move.
  const place = `${province}/${props.district}/${notice?.id}/${inspection?.coordinates}`;
  const placeWas = useRef(place);
  const pinned = useRef(false);
  useEffect(() => {
    if (placeWas.current === place) return;
    placeWas.current = place;
    setLayersOpen(false);
    setMeasuring(false);
    setFeature(null);
    if (!pinned.current) setAsked(null);
    pinned.current = false;
  }, [place]);

  const onPin = useCallback(
    (shape: DistrictShape, adverts: FarmNotice[]) => {
      if (adverts.length === 1) return onNotice(adverts[0]);
      // A pin can lie in another province, so the way there goes through the
      // country, which also puts down the advert or spot being read.
      onProvince(null);
      useExplorer.getState().selectDistrict(shape.province, shape.id);
      pinned.current = true;
      setLayersOpen(false);
      setMeasuring(false);
      setAsked("adverts");
    },
    [onNotice, onProvince],
  );

  const open = layersOpen
    ? "layers"
    : measuring
      ? "measure"
      : feature
        ? "feature"
        : reading
          ? "dossier"
          : room === "sheet" && asked === "adverts"
            ? "adverts"
            : province && (room === "two" || asked === "province")
              ? "province"
              : null;

  const close = useCallback(() => {
    // Focus goes back to the place, not to the top of the page.
    requestAnimationFrame(() => title.current?.focus({ preventScroll: true }));
    if (open === "layers") setLayersOpen(false);
    else if (open === "measure") setMeasuring(false);
    else if (open === "feature") setFeature(null);
    else if (open === "dossier") {
      if (province && district) onDistrict(district);
      else onProvince(province);
    } else if (open === "province" && room === "two") onProvince(null);
    else setAsked(null);
  }, [open, room, province, district, onDistrict, onProvince]);

  // What was opened over the place closes before Escape steps out of it.
  const over =
    open === "layers" || open === "measure" || open === "feature" ||
    (open !== "dossier" && asked !== null && room !== "two");
  useEffect(() => {
    if (!over) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      event.stopImmediatePropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [over, close]);

  const showLayers = (on: boolean) => {
    setLayersOpen(on);
    if (on) {
      setFeature(null);
      setMeasuring(false);
    }
  };
  const showMeasure = (on: boolean) => {
    setMeasuring(on);
    if (on) {
      setFeature(null);
      setLayersOpen(false);
    }
  };
  const showFeature = useCallback((next: InfrastructureFeature | null) => {
    setFeature(next);
    if (next) {
      setLayersOpen(false);
      setMeasuring(false);
    }
  }, []);

  const districtName =
    province && DISTRICTS_BY_PROVINCE[province].find((d) => d.id === district)?.name;
  const announcement = notice
    ? `Farm advert open: ${notice.name}.`
    : inspection
      ? `Selected point: ${inspection.coordinates[1].toFixed(4)}°, ${inspection.coordinates[0].toFixed(4)}°.`
      : districtName
        ? `Region selected: ${districtName}.`
        : province
          ? `Region selected: ${PROVINCES[province].name}.`
          : "South Africa: nine provinces.";

  const list = (
    <GovernmentNotices
      key={`${province}/${district}`}
      notices={notices}
      selected={notice?.id}
      onSelect={onNotice}
    />
  );
  const aboutProvince = province && room !== "two" && (
    <button type="button" className="btn land-about" onClick={() => setAsked("province")}>
      Districts, offices and farming in {PROVINCES[province].name}
    </button>
  );

  return (
    <div className="land-view" data-open={open ?? "none"} style={PIN as CSSProperties}>
      <p className="map-selection-chip sr-note" aria-live="polite">
        {announcement}
      </p>
      <LandPlace
        province={province}
        district={district}
        notices={notices}
        title={title}
        onProvince={onProvince}
        onDistrict={(id) => (id ? onDistrict(id) : onProvince(province))}
        onAdverts={room === "sheet" ? () => setAsked("adverts") : null}
      >
        {room !== "sheet" && (room === "two" || !open) && (
          <div className="land-list">
            {list}
            {aboutProvince}
          </div>
        )}
      </LandPlace>
      <AtlasMap
        province={province}
        district={district}
        notice={notice}
        inspection={inspection}
        initialCamera={props.initialCamera}
        onCamera={props.onCamera}
        onProvince={onProvince}
        onDistrict={onDistrict}
        onNotice={onNotice}
        onPin={onPin}
        onInspect={props.onInspect}
        onGround={setGround}
        layersOpen={layersOpen}
        onLayers={showLayers}
        measuring={measuring}
        onMeasure={showMeasure}
        onInfrastructure={showFeature}
        onSources={props.onSources}
        onFallback={props.onFallback}
        covering={`${room}/${open !== null}`}
      />
      {open === "feature" && feature && <InfrastructurePanel feature={feature} onClose={close} />}
      {open === "dossier" && (
        <LandDossier
          key={notice?.id ?? "spot"}
          notice={notice}
          point={inspection}
          ground={ground}
          onClose={close}
        />
      )}
      {open === "adverts" && (
        <Panel
          key="adverts"
          id="land-panel"
          title="State farm adverts"
          closeLabel="Close the adverts"
          onClose={close}
        >
          {list}
          {aboutProvince}
        </Panel>
      )}
      {open === "province" && province && (
        <Panel
          key={province}
          id="land-panel"
          title={`Farming in ${THE.has(province) ? "the " : ""}${PROVINCES[province].name}`}
          closeLabel="Close province"
          onClose={close}
        >
          <ProvincePanel
            code={province}
            district={district}
            onSelectDistrict={onDistrict}
            notices={FARM_NOTICES.filter((n) => n.province === province)}
            adverts={props.adverts.filter((l) => l.province === province)}
            hasFeed={props.hasFeed}
            onNotice={onNotice}
            onOpenOffices={props.onOffices}
          />
        </Panel>
      )}
    </div>
  );
}

/** Pins are the model's: the same by day and by night, like the land. */
const PIN = { "--pin": LAYERS.opportunity, "--pin-middle": SCENE.white };

/** Provinces whose names take an article in a sentence. */
const THE = new Set<ProvinceCode>(["FS", "EC", "WC", "NC"]);
