"use client";

import { useEffect, useRef } from "react";
import { storyOf, type Story } from "@/content/stories";
import { useExplorer } from "@/state/explorer";
import { sameSelection } from "@/state/url";

/**
 * The story being told, and the land kept in step with it. A new stop moves
 * the land there; the reader going somewhere else of their own accord ends
 * the story, rather than being pulled back to it.
 */
export function useStory(): { story: Story; step: number } | null {
  const told = useExplorer((s) => s.story);
  const selection = useExplorer((s) => s.selection);
  const story = told && storyOf(told.id);
  const step = story ? Math.min(told.step, story.stops.length - 1) : 0;
  const was = useRef<typeof told>(null);
  useEffect(() => {
    const moved = was.current !== told;
    was.current = told;
    if (!told) return;
    const at = story?.stops[step].at;
    if (at && sameSelection(at, selection)) return;
    if (at && moved) useExplorer.setState({ selection: at });
    else useExplorer.getState().setStory(null);
  }, [told, story, step, selection]);
  return story ? { story, step } : null;
}
