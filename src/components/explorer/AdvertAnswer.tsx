"use client";

import { NOTICE_CHECKED, type FarmNotice } from "@/content/farm-notices";
import { plural, shortDate } from "@/lib/format";
import { cx } from "@/lib/format";
import { useOpenCount } from "./usePlace";

/**
 * The first thing a farmer comes to find out: is there state land I can apply
 * for here? Said from the adverts that have been read, with the date they
 * were read, and never as more than that.
 */
export default function AdvertAnswer({ notices }: { notices: FarmNotice[] }) {
  const open = useOpenCount(notices);
  const n = notices.length;
  return (
    <p className="advert-answer">
      <i className={cx("state-pin", !open && "is-past")} aria-hidden="true" />{" "}
      {n === 0 ? (
        <>
          <b>No state farm adverts</b> have been matched here yet. That does not mean there is no
          state land.
        </>
      ) : (
        <>
          {open === 0 ? (
            <>
              <b>{n === 1 ? "The one state farm advert" : `All ${n} state farm adverts`}</b> we have
              read {n === 1 ? "has" : "have"} now closed.
            </>
          ) : (
            <>
              We have read{" "}
              <b>
                {n} state farm {plural(n, "advert")}
              </b>
              {open ? `. ${open} ${open === 1 ? "is" : "are"} still open for applications.` : "."}
            </>
          )}
        </>
      )}{" "}
      <span className="advert-checked">
        We last looked for new ones on <span className="num">{shortDate(NOTICE_CHECKED)}</span>.
      </span>
    </p>
  );
}
