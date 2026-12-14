"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PandaHead } from "@/components/brand/panda";

/** Shortest time the panda stays, so a fast page change doesn't flicker. */
const MIN_MS = 700;
/** Give up if a navigation never finishes (e.g. it failed). */
const MAX_MS = 5000;

/**
 * Shows a small bouncing panda whenever the visitor moves to another page:
 * from the click until the new page is in, and at least MIN_MS.
 * With reduced motion the panda still appears, but stands still (CSS).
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
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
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
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center">
      <div className="bp-pop-in flex flex-col items-center rounded-[2rem] border border-border bg-card/90 px-6 pt-6 pb-4 shadow-clay-lift backdrop-blur-md">
        <PandaHead className="bp-bounce w-16" />
        <span className="bp-bounce-shadow mt-1 h-2 w-11 rounded-full bg-foreground" />
      </div>
    </div>
  );
}
