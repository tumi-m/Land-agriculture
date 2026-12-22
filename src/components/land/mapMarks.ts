import * as maplibregl from "maplibre-gl";
import { geoCentroid } from "d3-geo";
import { FARM_NOTICES, type FarmNotice } from "@/content/farm-notices";
import { provinceBounds, type MapBounds } from "@/lib/atlas";
import { PROVINCES, SHORT_NAMES } from "@/content/provinces";
import { NOTICE_PARCELS, parcelFor } from "@/lib/cadastre";
import { noticeCountLabel, noticeInDistrict } from "@/lib/exploded-map";
import { decimal } from "@/lib/format";
import { DISTRICTS, PROVINCE_BOXES, PROVINCE_NAMES_AT, PROVINCE_SHAPES, type DistrictShape } from "@/lib/geo";
import { districtBounds } from "@/lib/terrain";
import type { ProvinceCode } from "@/lib/types";
import { shortDistrict } from "@/components/explorer/usePlace";
import { placeNames, type OpenGround } from "./lettering";

/** Closer than this the province names give way to the land itself. */
const PROVINCE_NAMES_TO = 7.1;
/** From here a matched farm's own name fits beside its pin. */
const FARM_NAMES_FROM = 8.5;

/** How far towards the edge of its place the middle of a name may move. */
const WITHIN = 0.7;
/** A province reaches over its neighbours' corners, so its name stays closer. */
const PROVINCE_WITHIN = 0.3;

/** Water and neighbours, in italics as on a printed map. */
const SEA_NAMES: { name: string; at: [number, number] }[] = [
  { name: "Atlantic Ocean", at: [15.4, -31.6] },
  { name: "Indian Ocean", at: [31.2, -32.6] },
  { name: "Lesotho", at: [28.05, -29.35] },
  { name: "Eswatini", at: [31.5, -26.55] },
];

export interface MarkActions {
  onProvince: (code: ProvinceCode) => void;
  onDistrict: (id: string) => void;
  onNotice: (notice: FarmNotice) => void;
  /** A pin stands for every advert in its district. */
  onPin: (district: DistrictShape, notices: FarmNotice[]) => void;
}

export interface MarkPlace {
  province: ProvinceCode | null;
  district: string | null;
  notice: FarmNotice | null;
}

interface Name {
  id: string;
  province: ProvinceCode;
  marker: maplibregl.Marker;
  button: HTMLButtonElement;
  text: HTMLElement;
  /** Half the place's extent, in degrees. */
  half: [number, number];
  rank: number;
  step?: number;
  size?: { width: number; height: number };
}
interface Pin {
  id: string;
  at: maplibregl.LngLat;
  marker: maplibregl.Marker;
  button: HTMLButtonElement;
  notices: FarmNotice[];
}

const provinceArea = (code: ProvinceCode) => PROVINCE_BOXES[code].width * PROVINCE_BOXES[code].height;
const LARGEST = Math.max(...PROVINCE_SHAPES.map((p) => provinceArea(p.code)));

/**
 * Names and pins on the map. They are real buttons, so the keyboard and a
 * screen reader reach every province, district and advert. `arrange` decides
 * which names have room; it runs on every frame of a move, so it only reads
 * sizes it has already measured.
 */
export function markMap(map: maplibregl.Map, actions: MarkActions, ground: () => OpenGround) {
  let place: MarkPlace = { province: null, district: null, notice: null };

  const button = (className: string, act: () => void) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = className;
    el.addEventListener("click", (event) => {
      event.stopPropagation();
      act();
    });
    return el;
  };
  const mark = (element: HTMLElement, at: [number, number]) =>
    new maplibregl.Marker({ element, opacityWhenCovered: "1" }).setLngLat(at).addTo(map);
  const lettered = (
    id: string,
    province: ProvinceCode,
    words: string,
    size: number,
    at: [number, number],
    bounds: MapBounds | null,
    act: () => void,
  ): Name => {
    const el = button("anatomy-label terrain-pin", act);
    el.style.setProperty("--size", size.toFixed(2));
    const text = el.appendChild(document.createElement("span"));
    text.textContent = words;
    const [[west, south], [east, north]] = bounds ?? [at, at];
    const half: Name["half"] = [(east - west) / 2, (north - south) / 2];
    return { id, province, marker: mark(el, at), button: el, text, half, rank: size };
  };

  const seas = SEA_NAMES.map(({ name, at }) => {
    const el = document.createElement("span");
    el.className = "terrain-sea-name";
    el.textContent = name;
    el.setAttribute("aria-hidden", "true");
    return mark(el, at);
  });

  const provinces = PROVINCE_SHAPES.map((shape) => {
    const name = lettered(
      shape.code,
      shape.code,
      shape.name,
      1 + 0.7 * Math.sqrt(provinceArea(shape.code) / LARGEST),
      PROVINCE_NAMES_AT[shape.code],
      provinceBounds(shape.code),
      () => actions.onProvince(shape.code),
    );
    name.button.dataset.short = SHORT_NAMES[shape.code];
    name.button.setAttribute("aria-label", `Open ${PROVINCES[shape.code].name}`);
    return name;
  });

  const districts = DISTRICTS.map((shape) =>
    lettered(
      shape.id,
      shape.province,
      shortDistrict(shape.name),
      1.375,
      geoCentroid(shape.geometry),
      districtBounds(shape.province, shape.id),
      () => actions.onDistrict(shape.id),
    ),
  );

  const pin = (
    id: string,
    className: string,
    at: [number, number],
    notices: FarmNotice[],
    label: string,
    act: () => void,
  ): Pin => {
    const el = button(className, act);
    el.setAttribute("aria-label", label);
    el.title = label;
    el.appendChild(document.createElement("i"));
    return { id, at: maplibregl.LngLat.convert(at), marker: mark(el, at), button: el, notices };
  };
  const pins: Pin[] = [];
  for (const shape of DISTRICTS) {
    const notices = FARM_NOTICES.filter((n) => !parcelFor(n.id) && noticeInDistrict(n, shape));
    if (!notices.length) continue;
    pins.push(
      pin(
        `district-${shape.id}`,
        "farm-area-pin",
        geoCentroid(shape.geometry),
        notices,
        `${shape.name}: ${noticeCountLabel(notices)}. Marks the district, not a farm.`,
        () => actions.onPin(shape, notices),
      ),
    );
  }
  for (const parcel of NOTICE_PARCELS.features) {
    const notice = FARM_NOTICES.find((n) => n.id === parcel.properties.noticeId);
    if (!notice) continue;
    const farm = pin(
      `parcel-${notice.id}`,
      "farm-parcel-pin",
      parcel.properties.coordinates,
      [notice],
      `${notice.name}, ${decimal(notice.hectares, 1)} ha. Matched farm boundary.`,
      () => actions.onNotice(notice),
    );
    const name = farm.button.appendChild(document.createElement("span"));
    name.textContent = notice.name;
    pins.push(farm);
  }

  const arrange = () => {
    const showProvinces = !place.province && map.getZoom() <= PROVINCE_NAMES_TO;
    const live = [
      ...provinces.filter(() => showProvinces),
      ...districts.filter((d) => d.province === place.province),
    ];
    const at = pins.map((p) => map.project(p.at));
    // A degree here in pixels, near enough for a name's reach.
    const degree =
      ((512 * 2 ** map.getZoom()) / 360) * (showProvinces ? PROVINCE_WITHIN : WITHIN);
    const boxes = live.map((name) => {
      const point = map.project(name.marker.getLngLat());
      // Measured once, in full: a name waiting as a dot has no width.
      if (!name.size && !name.button.classList.contains("is-dot") && name.text.offsetWidth)
        name.size = { width: name.text.offsetWidth, height: name.text.offsetHeight };
      return {
        id: name.id,
        x: point.x,
        y: point.y,
        ...(name.size ?? { width: 90, height: 28 }),
        reach: { x: name.half[0] * degree, y: name.half[1] * degree },
        rank: name.id === place.district ? 100 : name.rank,
        step: name.step,
      };
    });
    // Water keeps to its place, and gives way to everything on the land.
    for (const [i, sea] of seas.entries()) {
      const { x, y } = map.project(sea.getLngLat());
      const { offsetWidth: width, offsetHeight: height } = sea.getElement();
      boxes.push({ id: `sea-${i}`, x, y, width, height, reach: { x: 0, y: 0 }, rank: -1, step: 0 });
    }
    const placed = placeNames(boxes, at, ground());
    for (const name of live) {
      const spot = placed.get(name.id);
      name.button.classList.toggle("is-dot", !spot);
      name.marker.setOffset(spot?.offset ?? [0, 0]);
      name.step = spot?.step;
    }
    for (const [i, sea] of seas.entries())
      sea.getElement().style.visibility = placed.has(`sea-${i}`) ? "" : "hidden";
    const farms = map.getZoom() >= FARM_NAMES_FROM;
    for (const p of pins) p.button.classList.toggle("is-named", farms);
  };

  /** Which names belong to this place, and what is chosen in it. */
  const show = (next: MarkPlace) => {
    place = next;
    const near = map.getZoom() > PROVINCE_NAMES_TO;
    for (const name of provinces) name.button.hidden = !!place.province || near;
    const pinned = new Set(pins.map((p) => p.id));
    for (const name of districts) {
      name.button.hidden = name.province !== place.province;
      name.button.setAttribute("aria-pressed", String(name.id === place.district));
      name.button.classList.toggle("has-pin", pinned.has(`district-${name.id}`));
    }
    for (const p of pins) {
      const here = !!place.notice && p.notices.some((n) => n.id === place.notice!.id);
      const far = !!place.province && !p.notices.some((n) => n.province === place.province);
      p.button.classList.toggle("is-here", here);
      p.button.classList.toggle("is-far", far);
    }
    arrange();
  };

  return {
    arrange,
    show,
    refresh: () => show(place),
    remove() {
      for (const marker of [...seas, ...[...provinces, ...districts, ...pins].map((m) => m.marker)])
        marker.remove();
    },
  };
}
