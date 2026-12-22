import Panel from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { IconArrowOut } from "@/components/ui/icons";
import { AERIAL_CATALOGUE } from "@/lib/aerial";
import { shortDate } from "@/lib/format";
import { INFRASTRUCTURE } from "@/lib/infrastructure";
import type { TerrainQuality } from "@/lib/terrain-quality";

/** What the map is drawn from, each layer with its source, date and limits. */
export default function LayersPanel({
  disabled,
  satellite,
  onSatellite,
  aerial,
  onAerial,
  water,
  onWater,
  power,
  onPower,
  onNear,
  onRetry,
  quality,
  onQuality,
  onClose,
}: {
  disabled: boolean;
  satellite: boolean;
  onSatellite: (on: boolean) => void;
  aerial: boolean;
  onAerial: () => void;
  water: boolean;
  onWater: (on: boolean) => void;
  power: boolean;
  onPower: (on: boolean) => void;
  /** Goes close enough for the local detail to load. */
  onNear: () => void;
  onRetry: () => void;
  quality: TerrainQuality;
  onQuality: (quality: TerrainQuality) => void;
  onClose: () => void;
}) {
  return (
    <Panel
      id="layers-panel"
      className="land-layers"
      title="Map layers"
      closeLabel="Close map layers"
      onClose={onClose}
    >
      <section>
        <h3>The picture of the land</h3>
        <Segmented
          label="The picture of the land"
          options={[
            { id: "satellite", label: "Satellite" },
            { id: "relief", label: "Relief map" },
          ]}
          value={satellite ? "satellite" : "relief"}
          onChange={(id) => onSatellite(id === "satellite")}
        />
        <p className="source-note">
          Satellite: EOX, Copernicus Sentinel, 2016–17, about 10 m to a pixel. Relief: EOX and
          OpenStreetMap. Heights: Mapzen, USGS and SRTM, typically about 30 m.
        </p>
      </section>
      <section>
        <h3>Aerial photographs</h3>
        <p>Much finer than the satellite picture. They load only close to the ground.</p>
        <button
          type="button"
          className="btn-solid terrain-aerial-toggle"
          disabled={disabled}
          aria-pressed={aerial}
          onClick={onAerial}
        >
          {aerial ? "Turn off aerial close-up" : "Aerial close-up"}
        </button>
        <p className="source-note">
          NGI via Esri South Africa. The catalogue describes 2014–2016 photographs; the date they
          were taken here is not verified, and coverage and sharpness vary.{" "}
          <a className="link" href={AERIAL_CATALOGUE} target="_blank" rel="noreferrer">
            Aerial source and dates <IconArrowOut />
          </a>
        </p>
      </section>
      <section>
        <h3>Water and power</h3>
        <Switch label="Rivers and dams" checked={water} disabled={disabled} onChange={onWater} />
        <p className="source-note">
          {INFRASTRUCTURE.rivers.credit}. Rivers updated {shortDate(INFRASTRUCTURE.rivers.updated)},
          dams {shortDate(INFRASTRUCTURE.dams.updated)}. Main rivers from Natural Earth.
        </p>
        <Switch label="Transmission lines" checked={power} disabled={disabled} onChange={onPower} />
        <p className="source-note">
          Gold dashes. {INFRASTRUCTURE.power.credit}. Updated{" "}
          {shortDate(INFRASTRUCTURE.power.updated)}.
        </p>
        <p className="panel-actions">
          <button type="button" className="btn" disabled={disabled} onClick={onNear}>
            Zoom in to load them
          </button>
          <button type="button" className="btn" disabled={disabled} onClick={onRetry}>
            Try again
          </button>
        </p>
        <p className="care">
          A line on the map does not mean a farm is connected. Mapped water does not mean a water
          right, or water today.
        </p>
      </section>
      <section>
        <label className="field">
          Drawing quality
          <select
            value={quality}
            onChange={(event) => onQuality(event.target.value as TerrainQuality)}
          >
            <option value="balanced">Balanced (recommended)</option>
            <option value="detail">Sharper</option>
            <option value="economy">Save data, flat map</option>
          </select>
        </label>
      </section>
    </Panel>
  );
}
