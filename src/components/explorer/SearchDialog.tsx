"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import ProvinceShape from "@/components/ProvinceShape";
import { IconClose, IconSearch } from "@/components/ui/icons";
import { PROVINCES, PROVINCE_ORDER } from "@/content/provinces";
import { plural } from "@/lib/format";
import { DISTRICTS_BY_PROVINCE } from "@/lib/geo";
import { emptyMessage, search, type SearchHit } from "@/lib/search";

/** More than anyone scrolls through; past this, another word helps more. */
const MOST = 40;

const GROUPS: Record<SearchHit["kind"], string> = {
  province: "Provinces",
  district: "Districts",
  notice: "State farm adverts",
  point: "A point on the map",
};

/** The second line, without the kind the group's heading already gives. */
function detail(hit: SearchHit): string {
  if (hit.kind === "province") {
    const n = DISTRICTS_BY_PROVINCE[hit.province].length;
    return `${n} ${plural(n, "district")}`;
  }
  const rest = hit.detail.slice(hit.detail.indexOf("·") + 1).trim();
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** Large places first, so a province is never under a long list of its districts. */
function grouped(hits: SearchHit[]) {
  const kinds = Object.keys(GROUPS) as SearchHit["kind"][];
  let from = 0;
  return kinds.filter((kind) => hits.some((hit) => hit.kind === kind)).map((kind) => {
    const inKind = hits.filter((hit) => hit.kind === kind);
    const group = { kind, hits: inKind, from };
    from += inKind.length;
    return group;
  });
}

/**
 * Find a province, district or lease notice by name or use, or paste a
 * Surveyor-General code or coordinates. A modal dialog, so focus stays in
 * it; type, move with the arrow keys, open with Enter, leave with Escape.
 * With nothing typed, or nothing found, it is a list of the provinces.
 */
export default function SearchDialog({
  open,
  onClose,
  onChoose,
}: {
  open: boolean;
  onClose: () => void;
  onChoose: (hit: SearchHit) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const groups = useMemo(() => grouped(search(query, MOST)), [query]);
  const hits = groups.flatMap((group) => group.hits);
  const typed = query.trim() !== "";
  const listId = useId();
  const optionId = (i: number) => `${listId}-${i}`;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      setQuery("");
      setActive(0);
      el.showModal();
    } else if (!open && el.open) el.close();
  }, [open]);

  // The arrow keys can walk past the edge of what is showing.
  useEffect(() => {
    if (active > 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const choose = (hit: SearchHit | undefined) => {
    if (!hit) return;
    onChoose(hit);
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      className="dialog search-dialog"
      aria-label="Search places and lease notices"
      onClose={onClose}
      onClick={(event) => {
        // A press on the backdrop, outside the plate, closes it.
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="search-field">
        <IconSearch />
        <input
          type="search"
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls={listId}
          aria-activedescendant={hits.length ? optionId(active) : undefined}
          aria-autocomplete="list"
          aria-label="Place, farm, use, Surveyor-General code or coordinates"
          placeholder="Find a district, farm or crop"
          value={query}
          autoFocus
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(hits.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              choose(hits[active]);
            }
          }}
        />
        <button type="button" className="icon-button" aria-label="Close search" onClick={onClose}>
          <IconClose />
        </button>
      </div>
      <div className="search-body">
        <p className="search-status" role="status">
          {!typed
            ? "You can also paste a Surveyor-General code or coordinates. Nothing you type leaves this device."
            : !hits.length
              ? emptyMessage(query)
              : hits.length === MOST
                ? `The first ${MOST} results. Add a word to narrow them.`
                : `${hits.length} ${plural(hits.length, "result")}`}
        </p>
        <div id={listId} role="listbox" aria-label="Results" className="search-results" hidden={!hits.length}>
          {groups.map((group) => (
            <div key={group.kind} role="group" aria-labelledby={`${listId}-${group.kind}`}>
              <h2 id={`${listId}-${group.kind}`} role="presentation">
                {GROUPS[group.kind]}
              </h2>
              {group.hits.map((hit, i) => {
                const at = group.from + i;
                return (
                  <div
                    key={at}
                    id={optionId(at)}
                    role="option"
                    className="row"
                    aria-selected={at === active}
                    onPointerMove={() => setActive(at)}
                    onClick={() => choose(hit)}
                  >
                    <b>{hit.label}</b>
                    <small>{detail(hit)}</small>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {!hits.length && (
          <section className="search-provinces" aria-labelledby={`${listId}-provinces`}>
            <h2 id={`${listId}-provinces`}>{typed ? "Or go to a province" : "Provinces"}</h2>
            <ul>
              {PROVINCE_ORDER.map((code) => (
                <li key={code}>
                  <button
                    type="button"
                    onClick={() =>
                      choose({ kind: "province", province: code, label: PROVINCES[code].name, detail: "Province" })
                    }
                  >
                    <ProvinceShape code={code} />
                    {PROVINCES[code].name}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </dialog>
  );
}
