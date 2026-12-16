"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PandaFigure } from "@/components/brand/panda-figure";

/** Shortest time the pandas stay: long enough for one whole high five. */
const MIN_MS = 1150;
/** Give up if a navigation never finishes (e.g. it failed). */
const MAX_MS = 5000;

/**
 * Shows a blue and a pink panda giving each other a high five whenever the
 * visitor moves to another page: from the click until the new page is in,
 * and at least MIN_MS. The card turns one full circle in that time. With
 * reduced motion they hold the high-five pose and the card stays upright (CSS).
 * Purely decorative: never blocks input, hidden from assistive tech.
 */
export function RouteTransition() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);
  const showing = useRef(false);
  const lastPath = useRef(pathname);
  const timer = useRef<number | undefined>(undefined);

  const hideAfter = useCallback((ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      showing.current = false;
      setVisible(false);
    }, ms);
  }, []);

  const show = useCallback(() => {
    shownAt.current = performance.now();
    showing.current = true;
    setVisible(true);
    hideAfter(MAX_MS);
  }, [hideAfter]);

  // Start on a click that leads to another page of this site.
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (
        (link.target && link.target !== "_self") ||
        link.hasAttribute("download")
      )
        return;
      const url = new URL(link.href, window.location.href);
      if (
        url.origin !== window.location.origin ||
        url.pathname === window.location.pathname
      )
        return;
      show();
    }
    // Back/Forward: only when the page itself changes, not just its query string.
    function onPopState() {
      if (window.location.pathname !== lastPath.current) show();
    }
    // Capture phase: Next's <Link> calls preventDefault before a bubbling listener would run.
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, [show]);

  // The new page is in: keep the panda for the rest of MIN_MS, then hide it.
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (!showing.current) {
      // Programmatic navigation (router.push) had no click: show a short bounce.
      const t = window.setTimeout(() => {
        show();
        hideAfter(MIN_MS);
      }, 0);
      return () => window.clearTimeout(t);
    }
    hideAfter(Math.max(0, MIN_MS - (performance.now() - shownAt.current)));
  }, [pathname, show, hideAfter]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center"
    >
      <div className="bp-hf-spin">
        <div className="bp-pop-in rounded-[2rem] border border-border bg-card/90 px-6 pt-5 pb-3 shadow-clay-lift backdrop-blur-md">
          <div className="bp-hf relative h-[77px] w-[108px]">
            <div className="bp-hf-left absolute top-0 left-0 w-16">
              <PandaFigure scarf="player-1" />
              <span className="bp-hf-arm dark:shadow-[0_0_0_1px_rgb(255_255_255/0.45)]" />
            </div>
            <div className="bp-hf-right absolute top-0 left-[44px] w-16">
              <div className="relative -scale-x-100">
                <PandaFigure scarf="player-2" />
                <span className="bp-hf-arm dark:shadow-[0_0_0_1px_rgb(255_255_255/0.45)]" />
              </div>
            </div>
            <svg
              viewBox="0 0 40 40"
              className="bp-hf-burst absolute -top-[9px] left-[40px] size-7"
              aria-hidden="true"
            >
              <g stroke="#f0a23b" strokeWidth={3} strokeLinecap="round">
                <path d="M20 3v7M20 30v7M3 20h7M30 20h7M8 8l5 5M27 27l5 5M32 8l-5 5M13 27l-5 5" />
              </g>
              <circle cx="20" cy="20" r="4" fill="#e0468f" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
