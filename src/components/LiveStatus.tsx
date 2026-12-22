'use client';

import { useEffect, useState } from 'react';
import { plural, relativeTime } from '@/lib/format';
import type { Dataset } from '@/lib/types';
import type { LiveState } from '@/lib/useLiveData';

/** Says whether an advert feed is attached and how fresh it is. */
export default function LiveStatus({
  dataset,
  state,
  changed,
  lastCheckedAt,
  onRefresh,
}: {
  dataset: Dataset;
  state: LiveState;
  changed: boolean;
  lastCheckedAt: number;
  onRefresh: () => void;
}) {
  // Relative times are client-only: the HTML may have been rendered hours ago.
  const [mounted, setMounted] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => {
    setMounted(true);
    const timer = window.setInterval(() => tick((n) => n + 1), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  const live = dataset.source === 'remote';
  // A configured feed that could not be read is not the same as no feed at
  // all: one means the catalogue is unavailable, the other that none was set.
  const failed = !live && !!dataset.sourceError;
  const tone =
    state === 'error' || failed ? 'is-critical' : changed ? 'is-new' : live ? 'is-good' : undefined;

  return (
    <div className="live-status">
      <i className={tone} aria-hidden="true" />
      <p>
        <b>
          {state === 'error'
            ? 'Reconnecting'
            : changed
              ? 'Adverts updated'
              : live
                ? 'Advert feed live'
                : failed
                  ? 'Advert feed unavailable'
                  : 'No advert feed'}
        </b>
        {failed && ` ${dataset.sourceError}`}
        {live && !!dataset.rejected && ` ${dataset.rejected} ${plural(dataset.rejected, 'record')} dropped.`}
        {live && mounted && ` Checked ${relativeTime(new Date(lastCheckedAt).toISOString())}.`}
      </p>
      {live && (
        <button type="button" className="btn" onClick={onRefresh}>
          Check now
        </button>
      )}
    </div>
  );
}
