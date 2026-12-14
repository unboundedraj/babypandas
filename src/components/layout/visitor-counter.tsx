"use client";

import { Eye } from "lucide-react";
import { animate } from "motion";
import { useEffect, useRef, useState } from "react";
import { motionReducedNow } from "@/lib/motion";
import { VISIT_SESSION_KEY } from "@/lib/visits";

const format = new Intl.NumberFormat("en");

/**
 * Site-wide visit count. The first page of a browser session counts the
 * visit (POST); later pages only read it (GET). Hidden if there is no database.
 */
export function VisitorCounter() {
  const [count, setCount] = useState<number | null>(null);
  const numberRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let cancelled = false;
    let counted = false;
    try {
      counted = sessionStorage.getItem(VISIT_SESSION_KEY) === "1";
    } catch {
      // storage blocked: just read the count
      counted = true;
    }
    fetch("/api/visits", { method: counted ? "GET" : "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { count: number | null } | null) => {
        if (cancelled || typeof data?.count !== "number") return;
        if (!counted) {
          try {
            sessionStorage.setItem(VISIT_SESSION_KEY, "1");
          } catch {}
        }
        setCount(data.count);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Count up to the number once it arrives.
  useEffect(() => {
    const el = numberRef.current;
    if (count === null || !el) return;
    if (motionReducedNow()) {
      el.textContent = format.format(count);
      return;
    }
    const controls = animate(Math.max(0, count - 40), count, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        el.textContent = format.format(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [count]);

  if (count === null) return null;

  return (
    <span className="bp-pop-in inline-flex items-center gap-1.5 tabular-nums" title="Times people opened babypandas">
      <Eye className="size-3.5" aria-hidden="true" />
      <span>
        <span aria-hidden="true" ref={numberRef}>
          {format.format(count)}
        </span>
        <span className="sr-only">{format.format(count)}</span> {count === 1 ? "visit" : "visits"}
      </span>
    </span>
  );
}
