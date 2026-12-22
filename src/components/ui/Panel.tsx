"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/lib/format";
import { useSheetDrag } from "@/lib/useSheetDrag";
import { IconChevronDown, IconChevronUp, IconClose } from "./icons";

/**
 * The one place details are read: a plate down the right-hand side of a wide
 * screen, and on a small one a sheet that rises from the bottom edge. The
 * sheet leaves the land in sight until the reader makes it tall, by its
 * button or by pulling its header.
 */
export default function Panel({
  id,
  title,
  kicker,
  swatch,
  closeLabel,
  onClose,
  className,
  foot,
  children,
}: {
  id: string;
  title: string;
  /** What the title belongs to, said above it. */
  kicker?: string;
  /** The colour this subject has on the map. */
  swatch?: string;
  closeLabel: string;
  onClose: () => void;
  className?: string;
  /** Controls that stay in reach under whatever is being read. */
  foot?: ReactNode;
  children: ReactNode;
}) {
  const [tall, setTall] = useState(false);
  const drag = useSheetDrag({ tall, onClose, onTall: setTall });
  return (
    <aside
      id={id}
      className={cx("panel", tall && "is-tall", className)}
      aria-label={kicker ? `${title}, ${kicker}` : title}
      data-overlay
      data-chrome
      data-edge="right bottom"
    >
      <div className="panel-head" {...drag}>
        <div>
          {kicker && <p className="panel-kicker">{kicker}</p>}
          <h2>
            {swatch && <i aria-hidden="true" style={{ background: swatch } as CSSProperties} />}
            {title}
          </h2>
        </div>
        <button
          type="button"
          className="icon-button panel-size"
          aria-label={tall ? "Make this panel shorter" : "Make this panel taller"}
          onClick={() => setTall(!tall)}
        >
          {tall ? <IconChevronDown /> : <IconChevronUp />}
        </button>
        <button type="button" className="icon-button" aria-label={closeLabel} onClick={onClose}>
          <IconClose />
        </button>
      </div>
      <div className="panel-body">{children}</div>
      {foot && <div className="panel-foot">{foot}</div>}
    </aside>
  );
}
