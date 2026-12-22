import Link from 'next/link';
import {
  ADVERTISED_ACCOUNTED,
  ADVERTISED_FARMS,
  ADVERTISED_TOTAL_PUBLISHED,
  PROVINCES,
  PROVINCE_ORDER,
} from '@/content/provinces';
import { group } from '@/lib/format';
import { Part } from './guide/parts';

const MAX = Math.max(...PROVINCE_ORDER.map((c) => PROVINCES[c].advertised2020));

/**
 * State land by province. Magnitude, one series, so one hue with the value at
 * the bar's tip; the other columns are plain numbers. There is no map on this
 * page, so a province opens the explorer on itself.
 */
export default function ProvinceRanking() {
  const ranked = [...PROVINCE_ORDER].sort(
    (a, b) => PROVINCES[b].advertised2020 - PROVINCES[a].advertised2020,
  );

  return (
    <Part title="State land by province" source="Published figures for the February and October 2020 release rounds" wide>
      <table className="guide-table guide-ranking">
        <caption>
          Advertised in October 2020 and released in February 2020: two past rounds, not land open
          today. Choose a province to see it on the map.
        </caption>
        <thead>
          <tr>
            <th scope="col">Province</th>
            <th scope="col">Advertised, October 2020</th>
            <th scope="col" className="is-number">
              Released, February 2020
            </th>
            <th scope="col" className="is-number">
              State share of the land
            </th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((code) => {
            const p = PROVINCES[code];
            return (
              <tr key={code}>
                <th scope="row">
                  <Link className="link guide-tap" href={`/?province=${code}`}>
                    {p.name}
                  </Link>
                </th>
                <td data-label="Advertised">
                  {p.advertised2020 > 0 ? (
                    <span className="ranking-value">
                      <i
                        className="grow-bar"
                        style={{ width: `${(p.advertised2020 / MAX) * 100}%` }}
                      />
                      <span className="num">{group(p.advertised2020)} ha</span>
                    </span>
                  ) : (
                    'Left out: reserve already taken up'
                  )}
                </td>
                <td data-label="Released" className="is-number num">
                  {p.released2020 !== null ? `${group(p.released2020)} ha` : 'Not published'}
                </td>
                <td data-label="State share" className="is-number num">
                  {p.stateLandSharePct !== null ? `${p.stateLandSharePct}%` : 'Not published'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        The October 2020 drive was announced as <b>{group(ADVERTISED_TOTAL_PUBLISHED)} ha</b> across{' '}
        <b>{ADVERTISED_FARMS} farms</b>. The provincial figures add up to{' '}
        <b>{group(ADVERTISED_ACCOUNTED)} ha</b>. The rest was not split by province when the figures
        were released, so both are shown as published.
      </p>
    </Part>
  );
}
