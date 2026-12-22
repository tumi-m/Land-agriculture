"use client";

import { notFound } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import ProvinceShape from "@/components/ProvinceShape";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import * as icons from "@/components/ui/icons";
import { Segmented } from "@/components/ui/Segmented";
import { SourceNote } from "@/components/ui/SourceNote";
import { Switch } from "@/components/ui/Switch";
import { LAND_KEY } from "@/lib/district-data";
import { PROVINCE_ORDER } from "@/content/provinces";

const COLOURS = [
  "sea", "sea-low", "sea-ink", "paper", "raised", "ink", "muted", "faint", "rule",
  "accent", "accent-soft", "state", "state-soft", "care", "care-ink", "good", "warn", "critical",
];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="page-section gallery-group" aria-label={title}>
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

/** Dev-only gallery: every shared class and primitive, in its main states. */
export default function DevUiPage() {
  const [depth, setDepth] = useState(0.4);
  const [rivers, setRivers] = useState(true);
  const [scale, setScale] = useState<"household" | "smallholder" | "commercial">("household");
  const [crop, setCrop] = useState("Maize");
  if (process.env.NODE_ENV === "production") notFound();
  const { IconSpeaker, ...plain } = icons;
  return (
    <div className="page" data-dev-ui>
      <SiteHeader current="explore" />
      <main id="main">
        <div className="page-head">
          <div>
            <h1>Parts of the interface</h1>
            <p>Every shared control and colour, in both themes. Shown in development only.</p>
          </div>
        </div>
        <div className="page-sheet">
          <Group title="Colours">
            {COLOURS.map((name) => (
              <span key={name} className="gallery-colour">
                <i style={{ background: `rgb(var(--${name}))` }} />
                {name}
              </span>
            ))}
          </Group>
          <Group title="Buttons and links">
            <button type="button" className="btn-solid">
              Find my route
            </button>
            <button type="button" className="btn">
              See the adverts <icons.IconArrowRight />
            </button>
            <button type="button" className="btn-solid" disabled>
              Not yet
            </button>
            <button type="button" className="icon-button" aria-label="Search">
              <icons.IconSearch />
            </button>
            <button type="button" className="icon-button" aria-label="Layers" aria-pressed>
              <icons.IconLayers />
            </button>
            <a className="link" href="#main">
              A link in running text
            </a>
          </Group>
          <Group title="Choices">
            <Segmented
              label="Farm scale"
              options={[
                { id: "household", label: "Household" },
                { id: "smallholder", label: "Smallholder" },
                { id: "commercial", label: "Commercial" },
              ]}
              value={scale}
              onChange={setScale}
            />
            <div className="chips" role="group" aria-label="Crop">
              {["Maize", "Citrus", "Dairy"].map((name) => (
                <button
                  key={name}
                  type="button"
                  className="chip"
                  aria-pressed={crop === name}
                  onClick={() => setCrop(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <Switch checked={rivers} onChange={setRivers} label="Rivers" />
            <Switch checked={false} onChange={() => {}} label="Not available here" disabled />
          </Group>
          <Group title="Slider and fields">
            <label className="slider" style={{ "--at": depth } as CSSProperties}>
              <span>Drag to open the land</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={depth}
                onChange={(event) => setDepth(Number(event.target.value))}
              />
              <small>Together</small>
              <small>Apart</small>
            </label>
            <label className="field">
              Your name
              <input type="text" />
            </label>
            <label className="field">
              Province
              <select>
                <option>Limpopo</option>
                <option>Gauteng</option>
              </select>
            </label>
          </Group>
          <Group title="Facts">
            <span className="chip">A fact</span>
            <span className="chip chip-good">Passed</span>
            <span className="chip chip-warn">Deadline ahead</span>
            <span className="chip chip-critical">Failed</span>
            <span>
              <i className="state-pin" /> A state farm advert
            </span>
            <span>
              <i className="state-pin is-past" /> Its closing date has passed
            </span>
            <p className="care">Pins mark districts, not farms.</p>
            <SourceNote source="Where a figure is from" resolution="how fine" date="how old" note="What it leaves out" />
          </Group>
          <Group title="Rows">
            <div className="rows">
              <button type="button" className="row">
                <b>A district</b>
                <small>What it measures</small>
              </button>
              <button type="button" className="row" aria-pressed>
                <b>The one chosen</b>
                <small>What it measures</small>
              </button>
              <button type="button" className="row">
                <b>Another district</b>
                <small>What it measures</small>
              </button>
            </div>
            <ul className="land-key">
              {LAND_KEY.map((c) => (
                <li key={c.code}>
                  <i style={{ background: c.colour }} />
                  {c.name}
                </li>
              ))}
            </ul>
          </Group>
          <Group title="Icons">
            {Object.entries(plain).map(([name, Icon]) => (
              <span key={name} className="gallery-icon" title={name}>
                <Icon />
              </span>
            ))}
            <span className="gallery-icon" title="IconSpeaker">
              <IconSpeaker on />
            </span>
          </Group>
          <Group title="Provinces">
            {PROVINCE_ORDER.map((code) => (
              <ProvinceShape key={code} code={code} />
            ))}
          </Group>
        </div>
      </main>
      <SiteFooter>
        <p>This page is not part of the published site.</p>
      </SiteFooter>
    </div>
  );
}
