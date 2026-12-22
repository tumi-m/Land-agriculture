"use client";

import { PROVINCES } from "@/content/provinces";
import { DISTRICTS_BY_PROVINCE } from "@/lib/geo";
import { useExplorer } from "@/state/explorer";
import { IconArrowRight, IconChevronRight, IconPlay, IconSearch } from "@/components/ui/icons";
import AdvertAnswer from "./AdvertAnswer";
import Locator from "./Locator";
import { usePlace } from "./usePlace";

/**
 * The place being looked at, lettered on the water beside it the way a map
 * carries its title: where it is, what it is called, and the way in.
 */
export default function StageTitle({
  panelOpen,
  onOpenPanel,
  onSearch,
  onFilm,
  onStories,
}: {
  panelOpen: boolean;
  onOpenPanel: () => void;
  onSearch: () => void;
  onFilm: () => void;
  onStories: () => void;
}) {
  const { province, district, name, notices } = usePlace();
  const selectProvince = useExplorer((s) => s.selectProvince);
  const selectDistrict = useExplorer((s) => s.selectDistrict);
  const count = province ? DISTRICTS_BY_PROVINCE[province].length : 0;
  return (
    <section className="stage-title" data-overlay data-chrome data-edge="none top">
      {province && (
        <nav className="stage-crumbs" aria-label="Where you are">
          <button type="button" onClick={() => selectProvince(null)}>
            South Africa
          </button>
          {district && (
            <>
              <IconChevronRight />
              <button type="button" onClick={() => selectDistrict(province, null)}>
                {PROVINCES[province].name}
              </button>
            </>
          )}
        </nav>
      )}
      <div className="stage-name">
        <h1 key={name}>{name}</h1>
        {province && <Locator province={province} district={district?.id ?? null} />}
      </div>
      <p className="stage-say">
        {district
          ? "Four layers of the same ground. Choose one to read it."
          : province
            ? `${count} districts. Choose one to open its layers.`
            : (
              <>
                <span className="wide-words">Nine provinces, 52 districts. </span>Choose a province to lift it out.
              </>
            )}
      </p>
      {!province && (
        <button type="button" className="stage-search" aria-haspopup="dialog" onClick={onSearch}>
          <IconSearch />
          <span>Find a district, farm or crop</span>
          <kbd aria-hidden="true">/</kbd>
        </button>
      )}
      {!province && <AdvertAnswer notices={notices} />}
      {!panelOpen && (
        <div className="stage-ways">
          <button
            type="button"
            className="btn-solid stage-open"
            aria-expanded={false}
            aria-controls="place-panel"
            onClick={onOpenPanel}
          >
            {district ? "Read the layers" : province ? `Farming in ${name}` : "See the adverts"}
            <IconArrowRight />
          </button>
          {!province && (
            <button type="button" className="btn" aria-haspopup="dialog" onClick={onFilm}>
              <IconPlay />
              Watch the film
            </button>
          )}
          {!province && (
            <button type="button" className="btn stage-stories" aria-controls="place-panel" onClick={onStories}>
              Follow a story
            </button>
          )}
        </div>
      )}
    </section>
  );
}
