import type { CanvasSource, Map as LibreMap } from "maplibre-gl";
import GROUND from "../../../public/data/layers/ground.json";

const CHART = "chart";
type Ring = readonly (readonly number[])[];

const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const TOP = mercator(GROUND.north);
const BOTTOM = mercator(GROUND.south);

/** The chart's rows are Mercator, so a place is a straight scale away. */
const place = (canvas: HTMLCanvasElement, [lon, lat]: readonly number[]): [number, number] => [
  ((lon - GROUND.west) / (GROUND.east - GROUND.west)) * canvas.width,
  ((TOP - mercator(lat)) / (TOP - BOTTOM)) * canvas.height,
];

/**
 * The chart the model stands on (scripts/data/bake-ground.mjs), laid round
 * the imagery with the country cut out of it. It is drawn on a grid of about
 * 2 km, so it gives way to plain sea before that could be seen.
 *
 * Resolves false when the chart does not load; the plain sea stays.
 */
export async function layChart(
  map: LibreMap,
  theme: "light" | "dark",
  country: readonly Ring[],
): Promise<boolean> {
  const image = new Image();
  image.src = `/data/layers/ground-${theme}.webp`;
  try {
    await image.decode();
  } catch {
    return false;
  }
  // The map may have been taken down, or the theme changed again, meanwhile.
  if (!map.style || map.getContainer().dataset.chart !== theme) return false;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const paper = canvas.getContext("2d");
  if (!paper) return false;
  paper.drawImage(image, 0, 0);
  paper.globalCompositeOperation = "destination-out";
  paper.beginPath();
  for (const ring of country) {
    ring.forEach((point, i) => paper[i ? "lineTo" : "moveTo"](...place(canvas, point)));
    paper.closePath();
  }
  paper.fill();

  const old = map.getSource<CanvasSource>(CHART);
  if (old) {
    map.removeLayer(CHART);
    map.removeSource(CHART);
  }
  map.addSource(CHART, {
    type: "canvas",
    canvas,
    animate: false,
    coordinates: [
      [GROUND.west, GROUND.north],
      [GROUND.east, GROUND.north],
      [GROUND.east, GROUND.south],
      [GROUND.west, GROUND.south],
    ],
  });
  const above = map.getStyle().layers.findIndex((layer) => layer.id === "sea") + 1;
  map.addLayer(
    {
      id: CHART,
      type: "raster",
      source: CHART,
      paint: {
        "raster-fade-duration": 0,
        "raster-opacity": ["interpolate", ["linear"], ["zoom"], 7, 1, 8.5, 0],
      },
    },
    map.getStyle().layers[above]?.id,
  );
  return true;
}
