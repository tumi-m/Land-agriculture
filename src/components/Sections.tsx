import { CATEGORIES, RENTAL_FORMULA } from '@/content/categories';
import { CASE_STUDIES } from '@/content/cases';
import { COORDINATION, DEPARTMENTS } from '@/content/departments';
import {
  BFS_CRITERIA,
  COLLATERAL_PROBLEM,
  FINANCE_TIERS,
  SUPPORT_PROGRAMMES,
} from '@/content/finance';
import { POLICY_TIMELINE, TRANSFERS } from '@/content/policy';
import {
  EXCLUSIONS,
  FORM_SECTIONS,
  RESIDENCE_RULE,
  SUBMISSION_RULE,
  TOTAL_DAYS,
} from '@/content/process';
import { RISKS } from '@/content/risks';
import { PROVINCES, PROVINCE_ORDER } from '@/content/provinces';
import { cx, group } from '@/lib/format';
import { GrantBar, Officials, Part, Phones } from './guide/parts';
import Timeline from './guide/Timeline';
import Preflight from './Preflight';
import SgCode from './SgCode';

const SELECTION_POLICY = 'Beneficiary Selection and Land Allocation Policy';
const DIRECTORIES = 'Departmental directories';
const GOVERNMENT = 'South African government policy documents';

/** Since the 2024 split the two departments do different things. People post to the wrong one. */
const WHO_DOES_WHAT = [
  {
    dept: 'DLRRD',
    full: 'Land Reform and Rural Development',
    lead: 'Minister Mzwanele Nyhontso',
    items: [
      'Applications for advertised farms (Form ALA)',
      'Lease agreements, renewals and the option to purchase',
      'Deeds registration, property surveys and the SG code',
      'Beneficiary selection and the allocation committees',
    ],
  },
  {
    dept: 'DoA + provincial departments',
    full: 'Agriculture',
    lead: 'Minister John Steenhuisen',
    items: [
      'CASP and Ilima/Letsema input and infrastructure grants',
      'Extension officers and technical advice',
      'Blended Finance and the Agro Energy Fund, with the Land Bank',
      'Biosecurity, veterinary services and export market access',
    ],
  },
];

/** The application, in the order it is done: may you, with what, to whom. */
export function ProcessSection() {
  return (
    <>
      <p className="guide-lead">
        That is about {TOTAL_DAYS} days if nothing stalls. The bar is drawn to scale. Choose a stage
        to read what happens in it.
      </p>
      <Timeline />

      <Part title="Who may not apply" source={SELECTION_POLICY}>
        <dl className="guide-facts">
          {EXCLUSIONS.map((e) => (
            <div key={e.id}>
              <dt>{e.rule}</dt>
              <dd>{e.detail}</dd>
            </div>
          ))}
        </dl>
      </Part>

      <Part title="What Form ALA asks for" source="Form ALA, Application for Agricultural State Land Allocation">
        <dl className="guide-facts">
          {FORM_SECTIONS.map((s) => (
            <div key={s.name}>
              <dt>{s.name}</dt>
              <dd>{s.detail}</dd>
            </div>
          ))}
        </dl>
      </Part>

      <Part title="Papers to attach" source="Form ALA annexures">
        <Preflight />
      </Part>

      <Part title="Copy the farm’s code exactly" source="Form ALA, property identification">
        <SgCode />
      </Part>

      <Part title="Hand it in sealed" source={GOVERNMENT}>
        <p>{SUBMISSION_RULE}</p>
        <p>
          <b>{RESIDENCE_RULE}</b>
        </p>
      </Part>

      <Part title="Two departments share the work" source={DIRECTORIES}>
        <div className="guide-pair">
          {WHO_DOES_WHAT.map((r) => (
            <div key={r.dept}>
              <h4>Department of {r.full}</h4>
              <p className="guide-quiet">
                {r.dept}. {r.lead}.
              </p>
              <ul className="guide-bullets">
                {r.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Part>

      <CategoryTable />
    </>
  );
}

/** The four tiers, as a comparison rather than four equal boxes. */
function CategoryTable() {
  return (
    <Part title="Your category sets your lease and your rent" source={SELECTION_POLICY} wide>
      <table className="guide-table">
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col">Who it describes</th>
            <th scope="col">Lease</th>
            <th scope="col">Rent</th>
            <th scope="col">Can you buy?</th>
          </tr>
        </thead>
        <tbody>
          {CATEGORIES.map((c) => (
            <tr key={c.id}>
              <th scope="row">
                {c.id}. {c.name}
                <small>{c.turnover}</small>
              </th>
              <td data-label="Who it describes">{c.profile}</td>
              <td data-label="Lease">{c.tenure}</td>
              <td data-label="Rent">{c.rental}</td>
              <td data-label="Can you buy?">{c.purchase}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <b>How rent is worked out: {RENTAL_FORMULA.expression}.</b> {RENTAL_FORMULA.note}
      </p>
    </Part>
  );
}

export function FinanceSection() {
  return (
    <>
      <p className="guide-lead">{COLLATERAL_PROBLEM}</p>

      <Part title="The smaller you are, the more is a grant" source="Blended Finance Scheme, run with the Land Bank">
        <ul className="rows guide-tiers">
          {FINANCE_TIERS.map((tier) => (
            <li key={tier.id}>
              <h4>{tier.producer}</h4>
              <p className="guide-quiet">Turnover: {tier.turnover}</p>
              <GrantBar grant={tier.grantPct} loan={tier.loanPct} />
              <p>
                The grant stops at <b className="num">{tier.capLabel}</b>.
              </p>
            </li>
          ))}
        </ul>
      </Part>

      <Part title="To qualify for blended finance" source="Blended Finance Scheme criteria">
        <ul className="guide-bullets">
          {BFS_CRITERIA.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </Part>

      <Part title="Three programmes that pay" source={GOVERNMENT}>
        <dl className="guide-facts">
          {SUPPORT_PROGRAMMES.map((p) => (
            <div key={p.name}>
              <dt>
                {p.name}
                {p.abbr && ` (${p.abbr})`}
              </dt>
              <dd>
                <b>{p.pays}.</b> {p.detail}
                <small>Run by the {p.runBy}.</small>
              </dd>
            </div>
          ))}
        </dl>
      </Part>
    </>
  );
}

export function PolicySection() {
  return (
    <>
      <Part title="The laws and policies behind your lease" source={GOVERNMENT}>
        <ol className="rows guide-eras">
          {POLICY_TIMELINE.map((era) => (
            <li key={era.name}>
              <b className="guide-year num">{era.year}</b>
              <div>
                <h4>
                  {era.name}
                  {era.abbr && ` (${era.abbr})`}
                </h4>
                <p>{era.summary}</p>
                <p>
                  <b>{era.outcome}</b>
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Part>

      <Part title="Land from other departments" source={GOVERNMENT}>
        <ul className="guide-pair">
          {TRANSFERS.map((t) => (
            <li key={t.from}>
              <span className="figure num">{group(t.hectares)} ha</span>
              <p>
                {t.parcels} parcels from {t.from} since {t.since}. {t.note}
              </p>
            </li>
          ))}
        </ul>
      </Part>

      <Part title="What has worked" source="Land reform and agriculture department publications">
        <ul className="rows guide-cases">
          {CASE_STUDIES.map((c) => (
            <li key={c.id}>
              <h4>{c.name}</h4>
              <p className="guide-quiet">
                {c.place}, {PROVINCES[c.province as keyof typeof PROVINCES]?.name ?? c.province}.{' '}
                {c.scale}.
              </p>
              <p>{c.what}</p>
              <p>
                <b>{c.lesson}</b>
              </p>
            </li>
          ))}
        </ul>
      </Part>
    </>
  );
}

export function RiskSection() {
  return (
    <>
      {RISKS.map((r, i) => (
        <Part key={r.id} title={r.title} source={i === 0 ? GOVERNMENT : undefined}>
          <p>{r.what}</p>
          <p>
            <b>What to do.</b> {r.soWhat}
          </p>
        </Part>
      ))}
    </>
  );
}

export function Directory() {
  return (
    <>
      <Part title="The nine provincial offices" source={DIRECTORIES}>
        <ul className="rows guide-offices">
          {PROVINCE_ORDER.map((code) => {
            const { name, pssc } = PROVINCES[code];
            return (
              <li key={code}>
                <div>
                  <h4>{name}</h4>
                  <p>{pssc.address}</p>
                </div>
                <Phones numbers={pssc.phones} whose={`the ${name} office`} />
                <details>
                  <summary>
                    People and postal address<span className="sr-note"> in {name}</span>
                  </summary>
                  <p>{pssc.postal}</p>
                  <Officials people={pssc.officials} />
                </details>
              </li>
            );
          })}
        </ul>
      </Part>

      {DEPARTMENTS.map((d) => (
        <Part key={d.id} title={d.name} source={DIRECTORIES}>
          <p>{d.owns}</p>
          <dl className="guide-lines">
            <Line label="Switchboard">
              <Phones numbers={[d.switchboard]} whose={`${d.abbr} switchboard`} />
            </Line>
            {d.enquiries && (
              <Line label="Enquiries">
                <Phones numbers={[d.enquiries]} whose={`${d.abbr} enquiries`} />
              </Line>
            )}
            <Line label="Email">
              <a className="link guide-tap" href={`mailto:${d.email}`}>
                {d.email}
              </a>
            </Line>
            <Line label="Address">{d.address}</Line>
            {d.postal && <Line label="Post">{d.postal}</Line>}
            <Line label="Minister">{d.minister}</Line>
            <Line label="Deputy minister">{d.deputy}</Line>
            <Line label="Director-General">{d.dg}</Line>
          </dl>
        </Part>
      ))}

      <Part title="Who keeps the two in step" source={GOVERNMENT}>
        <p>{COORDINATION}</p>
      </Part>
    </>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={cx(typeof children !== 'string' && 'has-control')}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
