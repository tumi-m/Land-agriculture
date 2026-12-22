'use client';

import { useState } from 'react';
import { cx } from '@/lib/format';

const CLEAN = /[^0-9A-Za-z]/g;
const LENGTH = 21;

/**
 * Every advertised farm is identified by its 21-character Surveyor-General code
 * rather than its name. Getting it wrong on the form identifies a different
 * parcel, so this checks the shape of what you have and says where to get it.
 *
 * It checks format only: there is no public lookup wired in here, and the app
 * does not pretend to resolve a code to a parcel.
 */
export default function SgCode() {
  const [value, setValue] = useState('');
  const cleaned = value.replace(CLEAN, '').toUpperCase();
  const length = cleaned.length;
  const ok = length === LENGTH;

  return (
    <>
      <p>
        Farms are advertised by name, but identified legally by a {LENGTH}-character Surveyor-General
        code. It appears on the advert, the title deed and the SG diagram. A farm name and portion
        number alone will not pin down the parcel.
      </p>

      <label className="field">
        Check a code
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Paste the code from the advert"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-describedby="sg-result"
        />
      </label>

      {/* One cell a character, to read against the advert. */}
      <div className="sg-cells num" aria-hidden="true">
        {Array.from({ length: LENGTH }, (_, i) => (
          <span key={i} className={cx(i < length && 'is-filled')}>
            {cleaned[i]}
          </span>
        ))}
      </div>
      <p id="sg-result" aria-live="polite" className={cx(length > 0 && (ok ? 'text-good' : 'text-critical'))}>
        {length === 0
          ? 'This checks the length only. It does not look the farm up.'
          : ok
            ? `All ${LENGTH} characters are there. Check each one against the advert before you submit.`
            : length > LENGTH
              ? `That is ${length} characters, ${length - LENGTH} too many. Letters and digits count; spaces and dashes do not.`
              : `${length} of ${LENGTH} characters. ${LENGTH - length} still missing.`}
      </p>

      <p>
        No code on the advert, or none you can read? The district office can look the parcel up from
        the farm name, portion number and municipality. Ask before the closing date, not after.
      </p>
    </>
  );
}
