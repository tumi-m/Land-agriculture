"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import BlockView from "./blocks/BlockView";
import { Reviewed } from "./guide/parts";
import { PROVINCES, PROVINCE_ORDER } from "@/content/provinces";
import {
  EMPTY_ANSWERS,
  QUESTION_COUNT,
  answered,
  compose,
  type Answers,
  type Employment,
  type Entity,
  type Scale,
} from "@/lib/pathfinder";
import type { ProvinceCode } from "@/lib/types";

const SCALES: { id: Scale; label: string; hint: string }[] = [
  {
    id: "household",
    label: "To feed my household",
    hint: "Little or no surplus sold",
  },
  {
    id: "smallholder",
    label: "Household plus some sales",
    hint: "Under about R1m a year",
  },
  {
    id: "medium",
    label: "A commercial operation",
    hint: "Roughly R1m to R10m a year",
  },
  { id: "large", label: "A large agribusiness", hint: "Above R10m a year" },
];

const EMPLOYMENT: { id: Employment; label: string }[] = [
  { id: "none", label: "None of these" },
  { id: "serving", label: "I or my spouse work for the state or an SOE" },
  { id: "left-service", label: "I left state employment in the last 2 years" },
  { id: "left-office", label: "I left political office in the last year" },
];

const ENTITIES: { id: Entity; label: string; hint: string }[] = [
  { id: "individual", label: "In my own name", hint: "Natural person" },
  {
    id: "entity",
    label: "Through a company, trust or co-op",
    hint: "Juristic entity",
  },
];

const ENTERPRISES = [
  "Poultry",
  "Beef cattle",
  "Goats",
  "Sheep",
  "Maize",
  "Vegetables",
  "Citrus",
  "Sugar cane",
  "Dairy",
  "Piggery",
];

const SOURCE = "State land policy and departmental directories";

export default function Pathfinder({
  onProvinceChange,
  selectedProvince,
  initialAnswers,
}: {
  selectedProvince?: ProvinceCode | null;
  onProvinceChange?: (code: ProvinceCode) => void;
  /** Preselects answers, for example from the guide page's URL. */
  initialAnswers?: Partial<Answers>;
}) {
  const [answers, setAnswers] = useState<Answers>({
    ...EMPTY_ANSWERS,
    ...initialAnswers,
  });
  useEffect(() => {
    if (selectedProvince)
      setAnswers((previous) => ({ ...previous, province: selectedProvince }));
  }, [selectedProvince]);
  const blocks = useMemo(() => compose(answers), [answers]);
  const progress = answered(answers);

  const set = <K extends keyof Answers>(key: K, value: Answers[K]) =>
    setAnswers((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="route">
      <div className="route-questions">
        <Question label="Where do you want to farm?">
          <div className="chips">
            {PROVINCE_ORDER.map((code) => (
              <Choice
                key={code}
                on={answers.province === code}
                onClick={() => {
                  set("province", code);
                  onProvinceChange?.(code);
                }}
              >
                {PROVINCES[code].name}
              </Choice>
            ))}
          </div>
        </Question>

        <Question label="How do you farm, or plan to?">
          <Options items={SCALES} chosen={answers.scale} onChoose={(id) => set("scale", id)} />
        </Question>

        <Question label="How would you apply?">
          <Options items={ENTITIES} chosen={answers.entity} onChoose={(id) => set("entity", id)} />
        </Question>

        <Question label="Does any of this apply to you?">
          <Options
            items={EMPLOYMENT}
            chosen={answers.employment}
            onChoose={(id) => set("employment", id)}
          />
        </Question>

        <Question label="What would you produce?" optional>
          <div className="chips">
            {ENTERPRISES.map((e) => (
              <Choice
                key={e}
                on={answers.enterprises.includes(e)}
                onClick={() =>
                  set(
                    "enterprises",
                    answers.enterprises.includes(e)
                      ? answers.enterprises.filter((x) => x !== e)
                      : [...answers.enterprises, e],
                  )
                }
              >
                {e}
              </Choice>
            ))}
          </div>
        </Question>

        {/* On a phone the answer is below the questions, so this follows. */}
        <p className="route-progress">
          <span aria-live="polite">
            {progress} of {QUESTION_COUNT} answered
          </span>
          {progress > 0 && (
            <>
              <button type="button" className="btn" onClick={() => setAnswers(EMPTY_ANSWERS)}>
                Start again
              </button>
              <a className="btn-solid" href="#my-route">
                See my route
              </a>
            </>
          )}
        </p>
      </div>

      <div id="my-route" className="route-answer" aria-live="polite">
        {blocks.length === 0 ? (
          <section>
            <h3 className="route-title">Your route appears here</h3>
            <p>
              Which category you fall into, what lease and rent that carries,
              whether you can ever own the land, what finance you qualify for,
              which office takes your form, and what to attach to it.
            </p>
          </section>
        ) : (
          <>
            {blocks.map((block, i) => (
              <BlockView key={block.id} block={block} index={i} />
            ))}
            <Reviewed source={SOURCE} />
          </>
        )}
      </div>
    </div>
  );
}

function Question({
  label,
  optional,
  children,
}: {
  label: string;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset>
      <legend>
        {label}
        {optional && <small> You may skip this.</small>}
      </legend>
      {children}
    </fieldset>
  );
}

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="chip" onClick={onClick} aria-pressed={on}>
      {children}
    </button>
  );
}

/** One answer of a few, each with room for a line that explains it. */
function Options<Id extends string>({
  items,
  chosen,
  onChoose,
}: {
  items: { id: Id; label: string; hint?: string }[];
  chosen: Id | null;
  onChoose: (id: Id) => void;
}) {
  return (
    <div className="route-options">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onChoose(item.id)}
          aria-pressed={chosen === item.id}
        >
          <b>{item.label}</b>
          {item.hint && <small>{item.hint}</small>}
        </button>
      ))}
    </div>
  );
}
