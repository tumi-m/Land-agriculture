"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The guide's section links, with the section being read marked. On a long
 * page this is the only map of where you are. A list beside the sheet on a
 * wide screen; a strip under the header on a small one.
 */
export default function SectionNav({
  sections,
}: {
  sections: { id: string; label: string }[];
}) {
  const nav = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState(sections[0].id);

  useEffect(() => {
    // A section is current while it crosses a line in the upper part of the
    // screen, under the sticky bars.
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        if (visible) setCurrent(visible.target.id);
      },
      { rootMargin: "-30% 0px -70% 0px" },
    );
    for (const { id } of sections) {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [sections]);

  // The strip scrolls sideways; keep the current section in it. Only the
  // strip moves: scrollIntoView would interrupt the page's own scrolling.
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>(`a[href="#${current}"]`);
    if (link) nav.current?.scrollTo({ left: link.offsetLeft - 16 });
  }, [current]);

  return (
    <nav ref={nav} aria-label="Guide sections" className="guide-sections">
      {sections.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          aria-current={current === s.id ? "location" : undefined}
        >
          {s.label}
        </a>
      ))}
    </nav>
  );
}
