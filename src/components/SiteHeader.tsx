"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { play, setSoundOn, soundOn } from "@/lib/sound";
import { onThemeChange } from "@/lib/tokens";
import type { ProvinceCode } from "@/lib/types";
import { cx } from "@/lib/format";
import { IconClose, IconMenu, IconMoon, IconSearch, IconSpeaker, IconSun } from "./ui/icons";

const THEME_KEY = "all-theme";

export type SitePage = "explore" | "guide" | "outline" | "verify" | "farm";

const LINKS: { page: SitePage | null; href: string; label: string }[] = [
  { page: "explore", href: "/", label: "Explore land" },
  { page: null, href: "/guide#applying", label: "How to apply" },
  { page: null, href: "/guide#money", label: "Funding" },
  { page: "guide", href: "/guide", label: "Guide" },
  { page: "outline", href: "/outline", label: "Outline" },
];

/**
 * The one header, the same on every page: whose site this is, the ways to
 * look at the land (the explorer passes its switch in), the pages, and the
 * way to an application. Below 1240 px the pages fold into a menu.
 */
export default function SiteHeader({
  current,
  province,
  onSearch,
  children,
}: {
  current: SitePage;
  /** Carried into the route finder, so it opens on the place being read. */
  province?: ProvinceCode | null;
  onSearch?: () => void;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const links = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      setOpen(false);
      toggle.current?.focus();
    };
    const onPress = (event: PointerEvent) => {
      const at = event.target as Node;
      if (!links.current?.contains(at) && !toggle.current?.contains(at)) setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress);
    };
  }, [open]);

  return (
    <header className="site-header" data-edge="top" data-chrome>
      <Link className="site-mark" href="/" aria-label="Asbonge Land Locator home">
        <b>Asbonge</b>
        <span>Land Locator</span>
      </Link>
      {children}
      <div ref={links} id="site-links" className={cx("site-links", open && "is-open")}>
        <nav aria-label="Main navigation">
          {LINKS.filter((link) => link.page !== current || current !== "explore").map((link) => (
            <Link
              key={link.label}
              href={link.href}
              aria-current={link.page === current ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="site-tools">
          <ThemeToggle />
          <SoundToggle />
        </div>
      </div>
      {onSearch && (
        <button
          type="button"
          className="icon-button"
          aria-haspopup="dialog"
          aria-keyshortcuts="/"
          aria-label="Search places and lease notices"
          onClick={onSearch}
        >
          <IconSearch />
        </button>
      )}
      <button
        ref={toggle}
        type="button"
        className="icon-button site-menu-toggle"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="site-links"
        onClick={() => setOpen(!open)}
      >
        {open ? <IconClose /> : <IconMenu />}
      </button>
      <a className="btn-solid" href={`/guide${province ? `?province=${province}` : ""}#route`}>
        Find my route
      </a>
    </header>
  );
}

/** Day or night. The choice is kept, and every page starts in it. */
function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => onThemeChange((theme) => setDark(theme === "dark")), []);
  const flip = () => {
    document.documentElement.classList.toggle("dark", !dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? "light" : "dark");
    } catch {
      /* private mode: the choice still holds until the page is closed */
    }
  };
  const label = dark ? "Switch to light theme" : "Switch to dark theme";
  return (
    <button type="button" className="icon-button" aria-label={label} title={label} onClick={flip}>
      {dark ? <IconSun /> : <IconMoon />}
      <span className="site-tool-label" aria-hidden="true">
        {dark ? "Light theme" : "Dark theme"}
      </span>
    </button>
  );
}

/** Interface sounds, off until asked for. */
function SoundToggle() {
  const [on, setOn] = useState(false);
  // Read after hydration, so the server and the first render agree.
  useEffect(() => setOn(soundOn()), []);
  const flip = () => {
    setOn(!on);
    setSoundOn(!on);
    if (!on) play("select");
  };
  return (
    <button
      type="button"
      className="icon-button sound-toggle"
      aria-pressed={on}
      aria-label="Interface sounds"
      title={on ? "Interface sounds on" : "Interface sounds off"}
      onClick={flip}
    >
      <IconSpeaker on={on} />
      <span className="site-tool-label" aria-hidden="true">
        {on ? "Sounds on" : "Sounds off"}
      </span>
    </button>
  );
}
