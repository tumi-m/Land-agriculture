"use client";
import { useState, type CSSProperties } from "react";
import {
  NOTICE_CHECKED,
  NOTICE_INDEX,
  noticeStatus,
  type FarmNotice,
} from "@/content/farm-notices";
import { cx, decimal, plural, sastDate, shortDate } from "@/lib/format";
import { useMountedNow } from "@/lib/useMountedNow";
import { IconArrowOut } from "@/components/ui/icons";

/** Past this many adverts a list needs a way to look inside it. */
const ENOUGH_TO_SEARCH = 6;

/**
 * The reviewed state farm adverts of one place, one row each: the farm, where
 * and how big, what it was advertised for, and whether its date has passed.
 */
export default function GovernmentNotices({
  notices,
  onSelect,
  selected,
  now: fixedNow,
}: {
  notices: FarmNotice[];
  onSelect: (notice: FarmNotice) => void;
  /** The advert open beside the list, if one is. */
  selected?: string | null;
  /**
   * The instant to judge deadlines against. Left out, it is the browser's
   * clock once mounted — which is what keeps the server render free of
   * claims that would disagree with the client. Given, the answer is fixed.
   */
  now?: number;
}) {
  const [filter, setFilter] = useState<"all" | "open" | "past">("all");
  const [query, setQuery] = useState("");
  // Whether a deadline has passed depends on when you look. The page is
  // prerendered and revalidated, so the server's answer can be minutes or
  // days older than the reader's — and a different answer in the HTML than
  // in the first client render is a hydration mismatch, which makes React
  // throw away the whole server-rendered tree and redraw it. That happened
  // every time a deadline crossed between a render and a visit. So nothing
  // here says open or closed until the browser has its own clock; the first
  // paint carries only what is true at any time.
  const mountedNow = useMountedNow();
  const now = fixedNow ?? mountedNow;
  const at = now === null ? null : new Date(now);
  const status = (n: FarmNotice) => (at ? noticeStatus(n, at) : null);
  const open = at ? notices.filter((n) => status(n) === "Deadline ahead").length : null;
  const visible = notices.filter(
    (n) =>
      (filter === "all" || (status(n) === "Deadline ahead") === (filter === "open")) &&
      `${n.name} ${n.district} ${n.use}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div className="adverts">
      <p className="adverts-count">
        <b>
          {notices.length
            ? `${notices.length} reviewed ${plural(notices.length, "advert", "adverts")}${
                open === null ? "" : ` · ${open} with a deadline ahead`
              }`
            : "Coverage incomplete for this area"}
        </b>
      </p>
      <p className="adverts-note">
        We last looked for new adverts on {shortDate(NOTICE_CHECKED)}.{" "}
        {notices.length && open === 0
          ? "All of these have closed since they were published. Ask the listed officer about re-advertising or allocation status."
          : "A future deadline does not confirm current availability. Check with the listed officer."}
      </p>
      {notices.length > ENOUGH_TO_SEARCH && (
        <div className="adverts-tools">
          <label className="field">
            Find a farm or enterprise
            <input
              type="search"
              placeholder="Farm, district or crop"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="segmented" role="group" aria-label="Filter notice status">
            {(
              [
                ["all", "All"],
                ["open", "Deadline ahead"],
                ["past", "Past"],
              ] as const
            ).map(([id, name]) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      {visible.length > 0 && (
        <ul className="rows">
          {visible.map((n, i) => {
            const past = status(n) === "Closed";
            return (
              <li key={n.id}>
                <button
                  type="button"
                  className="row"
                  aria-current={selected === n.id || undefined}
                  // Its place in the list, for the staggered entrance in motion.css.
                  style={{ "--i": Math.min(i, 8) } as CSSProperties}
                  onClick={() => onSelect(n)}
                >
                  <b>{n.name}</b>
                  <b className="num">{decimal(n.hectares, 1)} ha</b>
                  <small>
                    {n.district}. {n.use}
                  </small>
                  {/* Held back until the browser has a clock: see `now` above. */}
                  <small className={cx("advert-status", past && "is-past")}>
                    {status(n) && (
                      <span className="sr-only">
                        {past ? "Past advert · deadline passed." : "Deadline ahead."}{" "}
                      </span>
                    )}
                    {status(n) ? (past ? "Closed" : "Closes") : "Deadline"} {sastDate(n.closes)}
                  </small>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!visible.length && (
        <p className="adverts-empty">
          {notices.length
            ? "No adverts match this filter. Try All or clear your search."
            : "No notice has been linked here yet. This does not mean no government land exists."}
        </p>
      )}
      {notices.some((n) => n.province === "NC") && (
        <p className="adverts-note">
          Northern Cape review covers the department’s 2026 index, not all state-owned land.
          Aasvogelpan’s district awaits confirmation; Kheis & Rooisand spans two districts.
        </p>
      )}
      <a className="link" href={NOTICE_INDEX} target="_blank" rel="noreferrer">
        Check official DLRRD adverts <IconArrowOut />
      </a>
    </div>
  );
}
