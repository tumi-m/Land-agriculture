import type { ReactNode } from 'react';
import { CONTENT_REVIEWED } from '@/content/meta';
import { cx, shortDate } from '@/lib/format';

/** Where a claim comes from and when it was last read, as a sentence. */
export function Reviewed({ source }: { source: string }) {
  return (
    <p className="source-note">
      {/* The date never breaks across two lines. */}
      {source}, reviewed {shortDate(CONTENT_REVIEWED).replace(/ /g, '\u00a0')}.
    </p>
  );
}

/**
 * One matter within a section: its heading and source in the margin, what
 * there is to read beside them. On a phone the margin sits on top.
 */
export function Part({
  title,
  source,
  wide = false,
  children,
}: {
  title: string;
  source?: string;
  /** For a table that needs the margin's width too. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cx('guide-part', wide && 'is-wide')}>
      <header>
        <h3>{title}</h3>
        {source && <Reviewed source={source} />}
      </header>
      <div className="guide-part-body">{children}</div>
    </section>
  );
}

const dial = (phone: string) => `tel:${phone.replace(/[^+\d]/g, '')}`;

/** An office's numbers, each one a tap away from ringing. */
export function Phones({ numbers, whose }: { numbers: string[]; whose: string }) {
  return (
    <p className="phones">
      {numbers.map((n) => (
        <a key={n} className="btn num" href={dial(n)} aria-label={`Phone ${whose}, ${n}`}>
          {n}
        </a>
      ))}
    </p>
  );
}

/** The people in an office, with a number and an address where published. */
export function Officials({
  people,
}: {
  people: { name: string; role: string; phone?: string; email?: string }[];
}) {
  return (
    <ul className="officials">
      {people.map((o) => (
        <li key={o.name + o.role}>
          <b>{o.name}</b>
          <small>{o.role}</small>
          <span className="guide-contact">
            {o.phone && (
              <a className="link num" href={dial(o.phone)}>
                {o.phone}
              </a>
            )}
            {o.email && (
              <a className="link" href={`mailto:${o.email}`}>
                {o.email}
              </a>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Grant against loan, drawn to scale and labelled on the bar itself. */
export function GrantBar({ grant, loan }: { grant: number; loan: number }) {
  return (
    <p className="grant-bar grow-bar">
      <span style={{ width: `${grant}%` }}>{grant}% grant</span>
      <span style={{ width: `${loan}%` }}>{loan}% loan</span>
    </p>
  );
}
