import { SourceNote } from "@/components/ui/SourceNote";
import { CONTENT_REVIEWED } from "@/content/meta";
import { NOTICE_CHECKED } from "@/content/farm-notices";
import { CATEGORIES } from "@/content/categories";
import { STAGES, TOTAL_DAYS } from "@/content/process";
import STATS from "@/data/district-stats.json";
import { noticePlacement } from "@/lib/exploded-map";
import { plural, shortDate } from "@/lib/format";
import { DISTRICTS, PROVINCE_SHAPES } from "@/lib/geo";
import { QUESTION_COUNT } from "@/lib/pathfinder";

const FILM_MADE = "2026-12-23";
/** The district the film opens (studio/src/film/data.ts). */
const OPENED = STATS.districts["cape-winelands-district"];
/** The answer the film arrives at: a smallholder's (studio/scripts/record.ts). */
const EXAMPLE = CATEGORIES.find((c) => c.id === 2)!;

/**
 * The studio's launch film (studio/, `npm run ship`). Nothing of it but the
 * poster loads until it is played.
 */
export function Film({ playing = false }: { playing?: boolean }) {
  return (
    <video
      className="film-tour-video"
      controls
      autoPlay={playing}
      preload="none"
      playsInline
      poster="/media/launch-poster.jpg"
      width={1920}
      height={1080}
      aria-label="Film: the land, the notices and the wait"
      aria-describedby="film-tour-says"
    >
      <source src="/media/launch.webm" type="video/webm" />
      <source src="/media/launch-720p.mp4" type="video/mp4" />
    </video>
  );
}

/**
 * Everything the film says, written out. The film is a recording of the
 * figures on the day it was made; the text is counted from the same data on
 * every build, so if the data moves on, the text says so first.
 */
export function FilmWords() {
  const placement = noticePlacement();
  return (
    <div className="film-tour-text">
      <p id="film-tour-says">44 seconds, no speech.</p>
      <details>
        <summary>Read what it says</summary>
        <ol id="film-tour-summary" className="film-tour-beats">
          <li>
            <b>
              {PROVINCE_SHAPES.length} provinces and {DISTRICTS.length} districts
            </b>{" "}
            come apart on the relief model as a finger pulls the app’s slider.
            <SourceNote
              source="District boundaries: Code for Germany, names updated to current official names"
              date={STATS.boundaries.date}
            />
          </li>
          <li>
            <b>{OPENED.name}</b> opens into its layers: land cover, soil at pH {OPENED.soilPh.mean.toFixed(1)},{" "}
            {OPENED.rain.mean} mm of rain a year, and {OPENED.notices.count} state land{" "}
            {plural(OPENED.notices.count, "advert", "adverts")}.
            <SourceNote
              source="ESA WorldCover v200, SoilGrids 2.0, CHIRPS v2.0 and DLRRD, on a grid of about 1.7 km"
              date={`${OPENED.landCover.date}, ${OPENED.soilPh.date}, ${OPENED.rain.date} and ${shortDate(OPENED.notices.date)}`}
            />
          </li>
          <li>
            <b>
              {placement.placed} of {placement.notices} reviewed lease notices
            </b>{" "}
            are pinned to {placement.districts} districts.{" "}
            {placement.spanning > 0 &&
              `${placement.spanning} ${plural(placement.spanning, "notice spans", "notices span")} two districts. `}
            {placement.awaiting > 0 &&
              `${placement.awaiting} ${plural(placement.awaiting, "awaits its district", "await their districts")}. `}
            Pins mark districts, not farms.
            <SourceNote source="DLRRD 2026 state farm lease adverts" date={`reviewed ${shortDate(NOTICE_CHECKED)}`} />
          </li>
          <li>
            <b>{QUESTION_COUNT} questions</b> find a route. The example is a
            smallholder in the Western Cape: a lease of {EXAMPLE.tenure}, at{" "}
            {EXAMPLE.rental}.
            <SourceNote
              source="State land policy and departmental directories"
              date={`reviewed ${shortDate(CONTENT_REVIEWED)}`}
            />
          </li>
          <li>
            <b>About {TOTAL_DAYS} days</b> from the closing day to a signed
            lease, through {STAGES.length} stages.
            <SourceNote
              source="Approximate stage durations from state land lease policy"
              date={`reviewed ${shortDate(CONTENT_REVIEWED)}`}
            />
          </li>
        </ol>
        <p>Made {shortDate(FILM_MADE)} from these figures.</p>
      </details>
    </div>
  );
}

/** The film at the head of the guide, before anything has to be read. */
export default function FilmTour() {
  return (
    <section id="film" aria-label="The film" className="film-tour">
      <Film />
      <FilmWords />
    </section>
  );
}
