"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Maximize, Minimize } from "lucide-react";
import { Button } from "@/components/ui/button";

const subscribe = (fn: () => void) => {
  document.addEventListener("fullscreenchange", fn);
  return () => document.removeEventListener("fullscreenchange", fn);
};
const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

/**
 * Full screen for a game's play area (the browser's Fullscreen API). `ref`
 * goes on the element to fill the screen; `active` is true while it does.
 * F toggles it too. Not offered where the browser can't do it (iPhone Safari).
 */
export function useFullscreen<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const supported = useSyncExternalStore(
    () => () => {},
    () => Boolean(document.fullscreenEnabled),
    () => false,
  );
  const [active, setActive] = useState(false);
  const [error, setError] = useState(false);
  useEffect(
    () =>
      subscribe(() =>
        setActive(
          document.fullscreenElement !== null &&
            document.fullscreenElement === ref.current,
        ),
      ),
    [],
  );

  const toggle = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    ref.current
      ?.requestFullscreen({ navigationUI: "hide" })
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        e.code !== "KeyF" ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        typing(e.target)
      )
        return;
      e.preventDefault();
      toggle();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  // Leave full screen when the game page goes away.
  useEffect(
    () => () => {
      if (document.fullscreenElement)
        void document.exitFullscreen().catch(() => {});
    },
    [],
  );

  return { ref, active, supported: supported && !error, toggle };
}

export function FullscreenButton({
  fs,
}: {
  fs: { active: boolean; supported: boolean; toggle: () => void };
}) {
  if (!fs.supported) return null;
  return (
    <Button
      variant="outline"
      size="icon-lg"
      onClick={fs.toggle}
      aria-label={fs.active ? "Exit full screen" : "Full screen"}
      title={fs.active ? "Exit full screen (F)" : "Full screen (F)"}
    >
      {fs.active ? (
        <Minimize aria-hidden="true" />
      ) : (
        <Maximize aria-hidden="true" />
      )}
    </Button>
  );
}
