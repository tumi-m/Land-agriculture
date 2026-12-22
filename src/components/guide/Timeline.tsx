'use client';

import { useState } from 'react';
import { IconChevronDown } from '@/components/ui/icons';
import { STAGES, TOTAL_DAYS } from '@/content/process';
import { Reviewed } from './parts';

/**
 * The committee chain as one bar, each stage as long as it takes. The rows
 * under it carry the same numbers, and the open one is inked on the bar.
 */
export default function Timeline() {
  const [openStage, setOpenStage] = useState<string | null>(STAGES[1].id);

  return (
    <div className="timeline">
      {/* The rows below say all of this in words. */}
      <div
        className="timeline-bar grow-bar"
        aria-hidden="true"
        style={{ gridTemplateColumns: STAGES.map((s) => `${s.days}fr`).join(' ') }}
      >
        {STAGES.map((stage, i) => (
          <span key={stage.id} className={openStage === stage.id ? 'is-open' : undefined}>
            {stage.days > 1 && (
              <>
                <b>{i + 1}</b>
                <i>{stage.duration}</i>
              </>
            )}
          </span>
        ))}
      </div>
      <p className="timeline-ends" aria-hidden="true">
        <span>Advert closes</span>
        <span>Lease signed, about day {TOTAL_DAYS}</span>
      </p>

      <ol className="rows">
        {STAGES.map((stage, i) => {
          const open = openStage === stage.id;
          return (
            <li key={stage.id}>
              <button
                type="button"
                className="timeline-stage"
                onClick={() => setOpenStage(open ? null : stage.id)}
                aria-expanded={open}
                aria-controls={`stage-${stage.id}`}
              >
                <span className="timeline-n" aria-hidden="true">
                  {i + 1}
                </span>
                <span>
                  <b>{stage.name}</b>
                  <small>{stage.actor}</small>
                </span>
                <span className="timeline-time">{stage.duration}</span>
                <IconChevronDown className="icon timeline-turn" />
              </button>
              <p id={`stage-${stage.id}`} className="timeline-detail" hidden={!open}>
                {stage.detail}
              </p>
            </li>
          );
        })}
      </ol>
      <Reviewed source="Approximate stage durations from state land lease policy" />
    </div>
  );
}
