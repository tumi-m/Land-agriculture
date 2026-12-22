"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PROVINCES, PROVINCE_ORDER } from "@/content/provinces";
import { LAND_LAYERS } from "@/lib/exploded-map";
import { DISTRICTS_BY_PROVINCE } from "@/lib/geo";
import type { ProvinceCode } from "@/lib/types";
import { CAMERA_PRESETS } from "@/scene/camera";
import { useExplorer, type CameraPresetId } from "@/state/explorer";
import { IconClose, IconMinus, IconMore, IconPlus, IconReframe } from "@/components/ui/icons";
import { Switch } from "@/components/ui/Switch";
import { usePlace } from "./usePlace";

/**
 * The model's one dock: a slider that opens the land, zoom, and a plate of
 * less-used options. What the slider moves depends on where the reader is,
 * and it says which: provinces, then districts, then the layers of one
 * district.
 */
export default function ModelDock({
  fresh,
  zoom,
  reframe,
  look,
  turning,
  toggleTurning,
  onDistrict,
  children,
}: {
  /** A first visit: say what the slider does. */
  fresh: boolean;
  zoom: (factor: number) => void;
  reframe: () => void;
  look: (preset: CameraPresetId) => void;
  turning: boolean;
  toggleTurning: () => void;
  onDistrict: (id: string | null) => void;
  /** Anything else that belongs with the options: the clip maker. */
  children?: ReactNode;
}) {
  const { province, district } = usePlace();
  const depth = useExplorer((s) => s.depth);
  const peel = useExplorer((s) => s.peel);
  const hidden = useExplorer((s) => s.hidden);
  const cameraPreset = useExplorer((s) => s.cameraPreset);
  const { setDepth, setPeel, setHidden, setIsolate, toggleHidden, selectProvince, selectDistrict } =
    useExplorer.getState();
  const [open, setOpen] = useState(false);
  const dock = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      setOpen(false);
      toggle.current?.focus();
    };
    const onPress = (event: PointerEvent) => {
      if (!dock.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress);
    };
  }, [open]);

  const [label, value, set] = district
    ? (["Lift the layers apart", peel, setPeel] as const)
    : province
      ? (["Pull the districts apart", depth, setDepth] as const)
      : (["Pull the provinces apart", depth, setDepth] as const);

  const reassemble = () => {
    setDepth(0);
    setPeel(0);
    setHidden(new Set());
    setIsolate(false);
    if (province && district) selectDistrict(province, null);
    setOpen(false);
  };

  return (
    <div
      ref={dock}
      className="stage-dock plate"
      data-overlay
      data-chrome
      data-edge="none bottom"
    >
      <label className="anatomy-slider slider" style={{ "--at": value } as CSSProperties}>
        <span>{fresh ? "Drag to open the land" : label}</span>
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          value={value}
          aria-label={label}
          aria-valuetext={`${Math.round(value * 100)}% apart`}
          onChange={(e) => set(Number(e.target.value))}
        />
        <small aria-hidden="true">Together</small>
        <small aria-hidden="true">Apart</small>
      </label>
      <div className="stage-zoom">
        <button type="button" className="icon-button" aria-label="Zoom in" onClick={() => zoom(0.8)}>
          <IconPlus />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Zoom out"
          onClick={() => zoom(1.25)}
        >
          <IconMinus />
        </button>
      </div>
      <button
        ref={toggle}
        type="button"
        className="icon-button"
        aria-label="View options"
        aria-expanded={open}
        aria-controls="view-options"
        onClick={() => setOpen(!open)}
      >
        {open ? <IconClose /> : <IconMore />}
      </button>
      <div
        id="view-options"
        className="stage-options plate"
        role="group"
        aria-label="View options"
        hidden={!open}
      >
        <div className="segmented" role="group" aria-label="Camera angle">
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={cameraPreset === preset.id}
              aria-label={`${preset.label} view`}
              onClick={() => look(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="stage-go">
          <label className="field">
            Province
            <select
              aria-label="Select province to explode"
              value={province ?? ""}
              onChange={(e) => selectProvince((e.target.value || null) as ProvinceCode | null)}
            >
              <option value="">All of South Africa</option>
              {PROVINCE_ORDER.map((code) => (
                <option key={code} value={code}>
                  {PROVINCES[code].name}
                </option>
              ))}
            </select>
          </label>
          {province && (
            <label className="field">
              District
              <select
                aria-label="Select district to peel"
                value={district?.id ?? ""}
                onChange={(e) => onDistrict(e.target.value || null)}
              >
                <option value="">All districts</option>
                {DISTRICTS_BY_PROVINCE[province].map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {district && (
          <fieldset className="stage-shown">
            <legend>Layers on the table</legend>
            {LAND_LAYERS.map((l) => (
              <Switch
                key={l.id}
                label={l.name}
                checked={!hidden.has(l.id)}
                onChange={() => toggleHidden(l.id)}
              />
            ))}
          </fieldset>
        )}
        <Switch label="Turn slowly" checked={turning} onChange={toggleTurning} />
        <div className="stage-actions">
          <button type="button" className="btn" aria-label="Reframe selection" onClick={reframe}>
            <IconReframe /> Centre
          </button>
          {/* A phone pinches; this is for a hand that cannot. */}
          <button type="button" className="btn is-compact" onClick={() => zoom(0.8)}>
            <IconPlus /> Closer
          </button>
          <button type="button" className="btn is-compact" onClick={() => zoom(1.25)}>
            <IconMinus /> Further
          </button>
          <button type="button" className="btn anatomy-reassemble" onClick={reassemble}>
            Reassemble
          </button>
          {children}
        </div>
      </div>
    </div>
  );
}
