"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parcelFor } from "@/lib/cadastre";
import { FARM_NOTICES, type FarmNotice } from "@/content/farm-notices";
import type { MapInspection } from "@/lib/map-selection";
import { useExplorer, parentOf, type CameraPose, type Selection } from "@/state/explorer";
import { isNavigation, mergeUrlSearch, readUrlState, type UrlFields } from "@/state/url";
import { useLiveData } from "@/lib/useLiveData";
import { cueFor, play } from "@/lib/sound";
import type { SearchHit } from "@/lib/search";
import type { Dataset, ProvinceCode } from "@/lib/types";
import SearchDialog from "./explorer/SearchDialog";
import SourcesDialog from "./explorer/SourcesDialog";
import { provinceOf } from "./explorer/usePlace";
import SiteHeader from "./SiteHeader";

const loading = (what: string) =>
  function Loading() {
    return (
      <div className="stage-state" role="status">
        <p>{what}</p>
      </div>
    );
  };
const ModelView = dynamic(() => import("./explorer/ModelView"), {
  ssr: false,
  // The same photograph of the model that ModelView shows until its first
  // frame, so the land is on screen while the scene is still downloading.
  loading: () => (
    <>
      <div className="model-poster" aria-hidden="true" />
      <div className="stage-state" role="status">
        <p>Assembling the land…</p>
      </div>
    </>
  ),
});
const LandView = dynamic(() => import("./land/LandView"), {
  ssr: false,
  loading: loading("Opening the land…"),
});
const Compare = dynamic(() => import("./compare/Compare"), {
  loading: loading("Reading the figures…"),
});

/** The three ways to look at the land. Compare hangs off the land's address. */
type Showing = "model" | "land" | "compare";
const VIEWS: { id: Showing; label: string }[] = [
  { id: "model", label: "Model" },
  { id: "land", label: "Land" },
  { id: "compare", label: "Compare" },
];

/**
 * Where a notice can be inspected on the ground: its matched cadastral parcel
 * first, then the coordinates its own document prints, and otherwise nowhere —
 * a district is not a farm location.
 */
function noticePoint(notice: FarmNotice): MapInspection | null {
  const parcel = parcelFor(notice.id);
  if (parcel) return { coordinates: parcel.properties.coordinates, elevation: null };
  return notice.coordinates ? { coordinates: notice.coordinates, elevation: null } : null;
}

interface Ground {
  notice: FarmNotice | null;
  inspection: MapInspection | null;
}
const NOWHERE: Ground = { notice: null, inspection: null };

/**
 * The explorer: one screen holding one of three views of the same place.
 *
 * What is being looked at lives in the store and is mirrored in the address
 * bar, so any view can be shared and Back works. This component owns that
 * mirror, search, sounds and Escape; each view owns everything on its stage.
 */
export default function LandLocator({ initial }: { initial: Dataset }) {
  const live = useLiveData(initial);
  const { dataset } = live;
  const view = useExplorer((s) => s.view);
  const selection = useExplorer((s) => s.selection);
  const metric = useExplorer((s) => s.metric);
  const depth = useExplorer((s) => s.depth);
  const camera = useExplorer((s) => s.camera);
  const story = useExplorer((s) => s.story);
  const {
    setDepth,
    setCamera,
    setView,
    setStory,
    setMetric,
    selectProvince,
    selectDistrict,
    selectLayer,
    selectNotice,
    selectPoint,
  } = useExplorer.getState();
  // The pose the link arrived with, read once. The live camera moves with
  // every pan, and the map only reads a starting pose at construction — so
  // this has to be the arrival value, not whatever the map has drifted to.
  const [arrivedCamera] = useState<CameraPose | null>(() =>
    typeof window === "undefined" ? null : readUrlState(window.location.search).camera,
  );
  const [compare, setCompare] = useState(false);
  const showing: Showing = view === "model" ? "model" : compare ? "compare" : "land";
  const show = (next: Showing) => {
    setCompare(next === "compare");
    setView(next === "model" ? "model" : "land");
    if (next === "model") setGround(NOWHERE);
  };

  /** The farm advert or the point on the ground being read, if any. */
  const [{ notice, inspection }, setGround] = useState<Ground>(NOWHERE);
  const [urlReady, setUrlReady] = useState(false);

  // A notice names its own province. A point, parcel or photo does not, so
  // the map keeps the province it was already showing rather than flying the
  // camera back out to the country the moment someone inspects the ground.
  const named = provinceOf(selection);
  const keepsProvince =
    selection.kind === "point" || selection.kind === "parcel" || selection.kind === "photo";
  const lastProvince = useRef<ProvinceCode | null>(null);
  if (!keepsProvince) lastProvince.current = named;
  const province = keepsProvince ? lastProvince.current : named;
  const district =
    selection.kind === "district" || selection.kind === "layer" ? selection.district : null;

  const hasFeed = dataset.source === "remote";
  const adverts = useMemo(
    () => (hasFeed ? dataset.listings : []),
    [hasFeed, dataset.listings],
  );

  const chooseNotice = useCallback(
    (item: FarmNotice) => {
      setGround({ notice: item, inspection: noticePoint(item) });
      setCompare(false);
      // The notice is the selection, so the link carries the farm rather than
      // its province, and a shared link reopens the dossier.
      selectNotice(item.id);
      setView("land");
    },
    [selectNotice, setView],
  );

  const inspectPoint = useCallback(
    (point: MapInspection) => {
      setGround({ notice: null, inspection: point });
      selectPoint({ lng: point.coordinates[0], lat: point.coordinates[1] });
    },
    [selectPoint],
  );
  const chooseProvince = useCallback(
    (code: ProvinceCode | null) => {
      selectProvince(code);
      setGround(NOWHERE);
    },
    [selectProvince],
  );
  const chooseDistrict = useCallback(
    (id: string | null) => {
      if (!province) return;
      selectDistrict(province, id);
      setGround(NOWHERE);
    },
    [province, selectDistrict],
  );

  /**
   * Applies one selection from a link: on first paint, and again whenever the
   * browser restores an entry. Every kind the grammar carries is handled here,
   * so a shared farm or point link opens the same screen the sharer saw.
   */
  const applySelection = useCallback(
    (at: Selection) => {
      if (at.kind === "province") {
        selectProvince(at.province);
        setGround(NOWHERE);
      } else if (at.kind === "district") {
        selectDistrict(at.province, at.district);
        setGround(NOWHERE);
      } else if (at.kind === "layer") {
        selectLayer(at.province, at.district, at.layer);
        setGround(NOWHERE);
      } else if (at.kind === "notice") {
        selectNotice(at.id);
        const item = FARM_NOTICES.find((n) => n.id === at.id) ?? null;
        setGround({ notice: item, inspection: item ? noticePoint(item) : null });
        if (item) setView("land");
      } else if (at.kind === "point") {
        selectPoint({ lng: at.lng, lat: at.lat });
        setGround({
          notice: null,
          inspection: { coordinates: [at.lng, at.lat], elevation: null },
        });
      } else if (at.kind === "country") {
        selectProvince(null);
        setGround(NOWHERE);
      }
      // parcel and photo links are accepted by the grammar but have no
      // screen yet; they resolve to the land view without a false selection.
    },
    [
      selectProvince,
      selectDistrict,
      selectLayer,
      selectNotice,
      selectPoint,
      setView,
    ],
  );

  // What the last write put in the bar, so the next one knows whether the
  // place changed. A ref, not state: it must be current the moment popstate
  // runs, before the debounced write reads it.
  const written = useRef<UrlFields | null>(null);

  // Hydrate from the URL once on mount, then keep it in step (debounced).
  useEffect(() => {
    const {
      at,
      view: urlView,
      metric: urlMetric,
      depth: urlDepth,
      camera: urlCamera,
      story: urlStory,
    } = readUrlState(window.location.search);
    if (at.kind !== "country") applySelection(at);
    if (urlView !== "model") setView(urlView);
    if (urlMetric !== "advertised") setMetric(urlMetric);
    if (urlDepth !== null) setDepth(urlDepth);
    if (urlCamera) setCamera(urlCamera);
    if (urlStory) setStory(urlStory);
    setUrlReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate once
  }, []);

  useEffect(() => {
    if (!urlReady) return;
    const handle = window.setTimeout(() => {
      // mergeUrlSearch keeps every parameter the app does not own — a
      // campaign tag, a referrer — and replaces only its own keys.
      const next: UrlFields = { at: selection, view, metric, depth, camera, story };
      const search = mergeUrlSearch(window.location.search, next);
      const url = `${window.location.pathname}${search}`;
      // A new place gets its own entry so Back returns to the last one
      // instead of leaving the site. A new measure or depth on the same
      // place replaces, so a slider drag leaves one entry, not a hundred.
      if (isNavigation(written.current, next)) {
        window.history.pushState(null, "", url);
      } else {
        window.history.replaceState(null, "", url);
      }
      written.current = next;
    }, 200);
    return () => window.clearTimeout(handle);
  }, [selection, view, metric, depth, camera, story, urlReady]);

  // Back and Forward. The writer replaces the current entry rather than
  // pushing one, so this applies entries the browser restores from elsewhere
  // instead of fighting the debounced write.
  useEffect(() => {
    if (!urlReady) return;
    const onPop = () => {
      const state = readUrlState(window.location.search);
      // Adopt the restored entry before the write effect runs. Without this
      // the effect would see a changed place and push a new entry, so Back
      // would land where it started and never leave.
      written.current = {
        at: state.at,
        view: state.view,
        metric: state.metric,
        depth: state.depth,
        camera: state.camera,
        story: state.story,
      };
      applySelection(state.at);
      setView(state.view);
      setStory(state.story);
      setMetric(state.metric);
      setDepth(state.depth ?? 0);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [urlReady, applySelection, setView, setStory, setMetric, setDepth]);

  // Search: "/" opens it from anywhere but a text field, as on most sites.
  const [searchOpen, setSearchOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input,select,textarea,[contenteditable]")) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const chooseHit = (hit: SearchHit) => {
    if (hit.kind === "notice") {
      const item = FARM_NOTICES.find((n) => n.id === hit.id);
      if (item) chooseNotice(item);
    } else if (hit.kind === "point") {
      applySelection({ kind: "point", lng: hit.lng, lat: hit.lat });
      setView("land");
    } else if (hit.kind === "district") {
      applySelection({ kind: "district", province: hit.province, district: hit.district });
    } else {
      applySelection({ kind: "province", province: hit.province });
    }
  };

  // Escape steps back out one level at a time. A view with something open
  // over the land takes the key first and closes that.
  useEffect(() => {
    if (selection.kind === "country" && !inspection && !notice) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (e.target instanceof HTMLElement && e.target.closest("input,select,textarea,dialog")) return;
      setGround(NOWHERE);
      if (notice || inspection) return selectProvince(province);
      const up = parentOf(selection);
      selectProvince(up.kind === "province" ? up.province : null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, notice, inspection, province, selectProvince]);

  const heard = useRef(selection);
  useEffect(() => {
    const before = heard.current;
    heard.current = selection;
    const cue = cueFor(before, selection);
    // Only for a change the reader has just made, never for the selection a
    // shared link arrives with.
    if (cue && (navigator.userActivation?.isActive ?? urlReady)) play(cue);
  }, [selection, urlReady]);

  const openOffices = () => window.location.assign("/guide#offices");

  return (
    <div className="explorer" data-view={showing}>
      <SiteHeader current="explore" province={province} onSearch={() => setSearchOpen(true)}>
        <div className="view-switch" role="group" aria-label="Ways to look at the land">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={showing === v.id}
              onClick={() => show(v.id)}
            >
              {v.label}
            </button>
          ))}
        </div>
      </SiteHeader>
      <main id="main" tabIndex={-1} aria-label="Explore South African provinces">
        {showing === "model" ? (
          <ModelView
            onNotice={chooseNotice}
            onTerrain={() => show("land")}
            onSearch={() => setSearchOpen(true)}
            onSources={() => setSourcesOpen(true)}
            onOffices={openOffices}
            adverts={adverts}
            hasFeed={hasFeed}
          />
        ) : showing === "land" ? (
          <LandView
            province={province}
            district={district}
            notice={notice}
            inspection={inspection}
            initialCamera={arrivedCamera}
            onCamera={setCamera}
            onProvince={chooseProvince}
            onDistrict={chooseDistrict}
            onNotice={chooseNotice}
            onInspect={inspectPoint}
            onSources={() => setSourcesOpen(true)}
            onOffices={openOffices}
            onFallback={() => setCompare(true)}
            adverts={adverts}
            hasFeed={hasFeed}
          />
        ) : (
          <Compare
            metric={metric}
            onMetric={setMetric}
            province={province}
            onProvince={chooseProvince}
            onSources={() => setSourcesOpen(true)}
          />
        )}
      </main>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} onChoose={chooseHit} />
      <SourcesDialog open={sourcesOpen} onClose={() => setSourcesOpen(false)} live={live} />
    </div>
  );
}
