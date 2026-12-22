'use client';

import type { CSSProperties, ReactNode } from 'react';
import Preflight from '../Preflight';
import { GrantBar, Officials, Phones } from '../guide/parts';
import { CATEGORIES } from '@/content/categories';
import { PROVINCES } from '@/content/provinces';
import { RISKS } from '@/content/risks';
import { STAGES, TOTAL_DAYS } from '@/content/process';
import { cx, group } from '@/lib/format';
import type { Block } from '@/lib/blocks';

/**
 * The registry: one component per block kind.
 *
 * A kind the registry does not know renders as nothing rather than crashing the
 * answer: the engine and the renderer are allowed to be at different versions.
 */
export default function BlockView({ block, index }: { block: Block; index: number }) {
  const style = { animationDelay: `${Math.min(index, 8) * 70}ms` };

  switch (block.kind) {
    case 'verdict': {
      const category = CATEGORIES.find((c) => c.id === block.category);
      if (!category) return null;
      return (
        <Shell style={style}>
          <h3 className="route-title">
            Category {category.id}: {category.name}
          </h3>
          <p>{block.because}</p>
          <p className="guide-quiet">Who the category is for: {category.profile}</p>
        </Shell>
      );
    }

    case 'blocker':
      return (
        <Shell style={style} className="care">
          <h3>{block.title}</h3>
          <p>{block.detail}</p>
          {block.clears && (
            <p>
              <b>When it clears.</b> {block.clears}
            </p>
          )}
        </Shell>
      );

    case 'tenure': {
      const category = CATEGORIES.find((c) => c.id === block.category);
      if (!category) return null;
      return (
        <Shell style={style}>
          <h3>What you would be offered</h3>
          <dl className="guide-lines">
            <Field label="Lease" value={category.tenure} />
            <Field label="Rent" value={category.rental} />
            <Field label="Buying" value={category.purchase} />
            <Field label="Support" value={category.support} />
          </dl>
        </Shell>
      );
    }

    case 'finance': {
      const { tier } = block;
      return (
        <Shell style={style}>
          <h3>Money: the Blended Finance Scheme</h3>
          <GrantBar grant={tier.grantPct} loan={tier.loanPct} />
          <dl className="guide-lines">
            <Field label="Meant for" value={tier.producer} />
            <Field label="Turnover" value={tier.turnover} />
            <Field label="Most you can get" value={`${tier.capLabel} as a grant`} />
          </dl>
        </Shell>
      );
    }

    case 'office': {
      const { name, pssc } = PROVINCES[block.province];
      return (
        <Shell style={style}>
          <h3>Where your application goes</h3>
          <p>
            <b>{name} Provincial Shared Service Centre.</b> {pssc.address}
          </p>
          <Phones numbers={pssc.phones} whose={`the ${name} office`} />
          <Officials people={pssc.officials.slice(0, 3)} />
        </Shell>
      );
    }

    case 'checklist':
      return (
        <Shell style={style}>
          <h3>Papers to attach</h3>
          <Preflight applicant={block.applicant} />
        </Shell>
      );

    case 'timeline':
      return (
        <Shell style={style}>
          <h3>About {TOTAL_DAYS} days from closing to a signed lease</h3>
          <dl className="guide-lines is-ends">
            {STAGES.map((stage) => (
              <Field key={stage.id} label={stage.name} value={stage.duration} />
            ))}
          </dl>
        </Shell>
      );

    case 'province-fit': {
      const record = PROVINCES[block.province];
      return (
        <Shell style={style}>
          <h3>Farming in {record.name}</h3>
          <p>{record.systems}</p>
          {block.matched.length > 0 && (
            <p>
              <b className="text-good">Good fit:</b> {block.matched.join(', ')}. Established here.
            </p>
          )}
          {block.unmatched.length > 0 && (
            <p>
              <b>Less established:</b> {block.unmatched.join(', ')}. Possible, but expect to argue it
              in your business plan.
            </p>
          )}
          <p>
            <b>{group(record.advertised2020)} ha</b> of state land were advertised here in October
            2020.
            {record.stateLandSharePct !== null && (
              <>
                {' '}
                <b>{record.stateLandSharePct}%</b> of the province’s registered surface is state
                land.
              </>
            )}
          </p>
        </Shell>
      );
    }

    case 'caution': {
      const risk = RISKS.find((r) => r.id === block.riskId);
      if (!risk) return null;
      return (
        <Shell style={style}>
          <h3>Know this first: {risk.title.charAt(0).toLowerCase() + risk.title.slice(1)}</h3>
          <p>{risk.what}</p>
          <p>
            <b>What to do.</b> {risk.soWhat}
          </p>
        </Shell>
      );
    }

    case 'note':
      return (
        <Shell style={style}>
          <h3>{block.title}</h3>
          <p>{block.body}</p>
        </Shell>
      );

    default:
      return null;
  }
}

function Shell({
  children,
  style,
  className,
}: {
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <section style={style} className={cx('animate-rise', className)}>
      {children}
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
