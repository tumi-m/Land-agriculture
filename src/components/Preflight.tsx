'use client';

import { useEffect, useMemo, useState } from 'react';
import { DOCUMENTS } from '@/content/process';
import { cx } from '@/lib/format';

const STORE = 'all-preflight';

export type Applicant = 'individual' | 'entity';

function saved(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORE) ?? '[]') as string[]);
  } catch {
    /* private mode: the checklist still works, it just will not persist */
    return new Set();
  }
}

/**
 * Form ALA pre-flight check.
 *
 * The department returns applications on missing annexures more often than on
 * weak plans, so this is a working checklist rather than a list to read: it
 * remembers what you have ticked and says what is still outstanding.
 */
export default function Preflight({ applicant: fixedApplicant }: { applicant?: Applicant }) {
  const [applicant, setApplicant] = useState<Applicant>(fixedApplicant ?? 'individual');
  const [have, setHave] = useState<Set<string>>(new Set());

  // The guide shows this list twice, in your route and under Applying. A tick
  // in one is a tick in the other.
  useEffect(() => {
    setHave(saved());
    const onTick = (event: Event) => setHave((event as CustomEvent<Set<string>>).detail);
    window.addEventListener(STORE, onTick);
    return () => window.removeEventListener(STORE, onTick);
  }, []);

  useEffect(() => {
    if (fixedApplicant) setApplicant(fixedApplicant);
  }, [fixedApplicant]);

  const items = useMemo(
    () => DOCUMENTS.filter((d) => d.appliesTo === 'everyone' || applicant === 'entity'),
    [applicant],
  );

  const done = items.filter((i) => have.has(i.label)).length;
  const ready = done === items.length;

  const toggle = (label: string) => {
    const next = new Set(have);
    if (!next.delete(label)) next.add(label);
    try {
      localStorage.setItem(STORE, JSON.stringify([...next]));
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new CustomEvent(STORE, { detail: next }));
  };

  return (
    <div className="preflight">
      {!fixedApplicant && (
        <div className="segmented" role="group" aria-label="Who is applying">
          {(['individual', 'entity'] as Applicant[]).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setApplicant(a)}
              aria-pressed={applicant === a}
            >
              {a === 'individual' ? 'In my own name' : 'Company, trust or co\u2011op'}
            </button>
          ))}
        </div>
      )}

      <ul className="rows">
        {items.map((item) => (
          <li key={item.label}>
            <label className="preflight-item">
              <input
                type="checkbox"
                checked={have.has(item.label)}
                onChange={() => toggle(item.label)}
              />
              <span>
                {item.label}
                {item.note && <small>{item.note}</small>}
              </span>
            </label>
          </li>
        ))}
      </ul>

      <p aria-live="polite" className={cx(ready && 'text-good')}>
        <b>
          {done} of {items.length} ready.
        </b>{' '}
        {ready
          ? 'Seal the set in an envelope endorsed with the farm name and deposit it in the tender box at the office handling that district.'
          : 'Applications are returned on missing annexures more often than on weak business plans. Get these together before the advert closes.'}
      </p>
    </div>
  );
}
