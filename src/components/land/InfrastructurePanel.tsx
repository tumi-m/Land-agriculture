import Panel from "@/components/ui/Panel";
import { IconArrowOut } from "@/components/ui/icons";
import type { InfrastructureFeature } from "@/components/InfrastructureOverlay";
import { decimal, shortDate } from "@/lib/format";
import { INFRASTRUCTURE } from "@/lib/infrastructure";

/** One river, dam or power line: what its source recorded, and no more. */
export default function InfrastructurePanel({
  feature,
  onClose,
}: {
  feature: InfrastructureFeature;
  onClose: () => void;
}) {
  const source = INFRASTRUCTURE[feature.kind];
  const text = (value: unknown) =>
    value === null || value === undefined || value === "" ? null : String(value);
  const rows: [string, string | null][] = [
    ["Class", text(feature.classification)],
    ["Voltage", text(feature.voltage) && `${text(feature.voltage)} (the source gives no unit)`],
    ["Mapped area", text(feature.hectares) && `${decimal(Number(feature.hectares), 2)} ha`],
    ["Status", text(feature.status)],
    ["Map year", text(feature.sourceYear)],
  ];
  return (
    <Panel
      id="infrastructure-panel"
      title={text(feature.name) ?? source.name}
      kicker={source.name}
      closeLabel="Close infrastructure information"
      onClose={onClose}
    >
      <dl className="land-facts">
        {rows.map(
          ([name, value]) =>
            value && (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      <p className="care">{source.note}</p>
      <p className="source-note">
        {source.credit}. Updated {shortDate(source.updated)}. Not live conditions.
      </p>
      <a className="link land-link" href={source.url} target="_blank" rel="noreferrer">
        Open the source <IconArrowOut />
      </a>
    </Panel>
  );
}
