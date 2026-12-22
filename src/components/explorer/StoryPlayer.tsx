"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import Panel from "@/components/ui/Panel";
import { SourceNote } from "@/components/ui/SourceNote";
import { IconArrowRight, IconChevronLeft } from "@/components/ui/icons";
import { STORIES, type Bar, type Stop, type Story } from "@/content/stories";
import { LAYERS } from "@/design/ramps";
import { cx } from "@/lib/format";

/** The stories there are, each a row that starts it. */
export function StoryList({ onStart, onClose }: { onStart: (id: string) => void; onClose: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  return (
    <Panel id="place-panel" title="Guided stories" closeLabel="Close the stories" onClose={onClose}>
      <p>The land moves as you read. Go at your own pace, and leave when you like.</p>
      <div className="rows">
        {STORIES.map((story, i) => (
          <button
            key={story.id}
            ref={i ? undefined : first}
            type="button"
            className="row story-row"
            onClick={() => onStart(story.id)}
          >
            <span>
              <b>{story.title}</b>
              <small>{story.about}</small>
              <small>{story.stops.length} stops</small>
            </span>
            <IconArrowRight />
          </button>
        ))}
      </div>
    </Panel>
  );
}

function Bars({ bars, measure, layer = "opportunity" }: Pick<Stop, "measure" | "layer"> & { bars: Bar[] }) {
  const top = Math.max(...bars.map((b) => b.value));
  const chosen = bars.some((b) => b.here);
  return (
    <figure className="story-bars" style={{ "--bar": LAYERS[layer] } as CSSProperties}>
      {measure && <figcaption>{measure}</figcaption>}
      <ul>
      {bars.map((b) => (
        <li key={b.name} className={cx(chosen && !b.here && "is-other")} aria-current={b.here || undefined}>
          <span>{b.name}</span>
          <i aria-hidden="true" style={{ "--share": b.value / top } as CSSProperties} />
          <span className="num">{b.shown}</span>
        </li>
      ))}
      </ul>
    </figure>
  );
}

/** One stop of a story: what to see here, and the way to the next. */
export default function StoryPlayer({
  story,
  step,
  onStep,
  onMore,
  onClose,
}: {
  story: Story;
  step: number;
  onStep: (step: number) => void;
  /** Back to the list of stories. */
  onMore: () => void;
  onClose: () => void;
}) {
  const stop = story.stops[step];
  const end = step === story.stops.length - 1;
  const next = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = body.current?.closest(".panel-body");
    if (scroller) scroller.scrollTop = 0;
    // The button that was pressed may be gone; keep the keyboard in the story.
    const lost = document.activeElement === document.body && navigator.userActivation?.hasBeenActive;
    if (lost) next.current?.focus({ preventScroll: true });
  }, [story.id, step]);
  return (
    <Panel
      id="place-panel"
      className="story"
      title={stop.title}
      kicker={story.title}
      closeLabel="Leave the story"
      onClose={onClose}
      foot={
        <>
          <button
            type="button"
            className="icon-button"
            aria-label="Previous stop"
            disabled={step === 0}
            onClick={() => onStep(step - 1)}
          >
            <IconChevronLeft />
          </button>
          <p className="num">
            Stop {step + 1} of {story.stops.length}
          </p>
          <button ref={next} type="button" className="btn-solid" onClick={() => (end ? onMore() : onStep(step + 1))}>
            {end ? "More stories" : "Next stop"}
            <IconArrowRight />
          </button>
        </>
      }
    >
      <div ref={body} key={step} className="story-stop" aria-live="polite">
        <p className="story-say">{stop.say}</p>
        {stop.figure && (
          <p className="story-figure">
            <strong className="num">{stop.figure.value}</strong> {stop.figure.label}
          </p>
        )}
        {stop.bars && <Bars bars={stop.bars} measure={stop.measure} layer={stop.layer} />}
        {end && (
          <a className="btn" href={story.then.href}>
            {story.then.label} <IconArrowRight />
          </a>
        )}
        <SourceNote {...stop.source} />
      </div>
    </Panel>
  );
}
