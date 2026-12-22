import type { ReactNode } from "react";
import {
  IconLayers,
  IconMinus,
  IconPlus,
  IconReframe,
  IconRotateLeft,
  IconRotateRight,
  IconRuler,
} from "@/components/ui/icons";

/** The map's one column of controls, docked to the edge beside the panel. */
export default function MapTools({
  disabled,
  flat,
  layersOpen,
  measuring,
  onZoom,
  onRotate,
  onFlat,
  onReframe,
  onLayers,
  onMeasure,
}: {
  disabled: boolean;
  flat: boolean;
  layersOpen: boolean;
  measuring: boolean;
  onZoom: (by: 1 | -1) => void;
  onRotate: (degrees: number) => void;
  onFlat: () => void;
  onReframe: () => void;
  onLayers: () => void;
  onMeasure: () => void;
}) {
  const tool = (label: string, act: () => void, icon: ReactNode, className = "") => (
    <button
      type="button"
      className={`icon-button ${className}`}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={act}
    >
      {icon}
    </button>
  );
  return (
    <div className="map-tools plate" data-overlay data-chrome data-edge="right none">
      <div className="terrain-navigation" role="group" aria-label="Move the map">
        {tool("Zoom in", () => onZoom(1), <IconPlus />, "is-zoom")}
        {tool("Zoom out", () => onZoom(-1), <IconMinus />, "is-zoom")}
        {tool("Rotate left", () => onRotate(-30), <IconRotateLeft />, "is-turn")}
        {tool("Rotate right", () => onRotate(30), <IconRotateRight />, "is-turn")}
        <button
          type="button"
          className="icon-button map-tilt"
          title={flat ? "Tilt the land" : "Look straight down"}
          disabled={disabled}
          onClick={onFlat}
        >
          {flat ? "3D" : "2D"}
        </button>
        {tool("Reset regional view", onReframe, <IconReframe />)}
      </div>
      <button
        type="button"
        className="icon-button"
        aria-label="Measure"
        title="Measure a line or a field"
        disabled={disabled}
        aria-expanded={measuring}
        aria-controls="measure-panel"
        onClick={onMeasure}
      >
        <IconRuler />
      </button>
      <button
        type="button"
        className="icon-button terrain-layers-toggle"
        aria-label="Map layers"
        title="Map layers"
        aria-expanded={layersOpen}
        aria-controls="layers-panel"
        onClick={onLayers}
      >
        <IconLayers />
      </button>
    </div>
  );
}
