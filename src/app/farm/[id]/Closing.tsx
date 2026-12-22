"use client";

import { noticeStatus, type FarmNotice } from "@/content/farm-notices";
import { sastDateTime } from "@/lib/format";
import { useMountedNow } from "@/lib/useMountedNow";

/**
 * The closing date, and whether it has passed. The page is built ahead of the
 * visit, so only the reader's own clock can say which.
 */
export default function Closing({ notice }: { notice: FarmNotice }) {
  const now = useMountedNow();
  const status = now === null ? null : noticeStatus(notice, new Date(now));
  return (
    <>
      <p className="farm-closing">
        {status === null ? "Closing date" : status === "Closed" ? "Closed" : "Closes"}{" "}
        <b>{sastDateTime(notice.closes)}</b>
      </p>
      {status === "Closed" && (
        <p className="care">
          The closing date has passed. Whether the farm was let or will be advertised again is not
          confirmed. Ask the officer before you prepare an application.
        </p>
      )}
    </>
  );
}
