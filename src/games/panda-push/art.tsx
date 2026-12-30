/** Panda Push pieces (viewBox 40 × 40), drawn for the game. Colours from `--pp-*` tokens. */
import type { Dir } from "./engine";

export function Panda({ facing }: { facing: Dir }) {
  const back = facing === "up";
  const side = facing === "left" || facing === "right";
  const look = facing === "left" ? -2 : facing === "right" ? 2 : 0;
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={facing === "left" ? "-scale-x-100" : undefined}>
      <ellipse cx="20" cy="36" rx="12" ry="3" className="fill-black/20" />
      {/* Body and arms. */}
      <ellipse cx="20" cy="28" rx="10" ry="9" className="fill-[var(--pp-fur)]" />
      <ellipse cx={side ? 27 : 11} cy="28" rx="3.6" ry="5.5" className="fill-[var(--pp-ink)]" />
      {!side && <ellipse cx="29" cy="28" rx="3.6" ry="5.5" className="fill-[var(--pp-ink)]" />}
      <ellipse cx="15" cy="36" rx="3.5" ry="2.4" className="fill-[var(--pp-ink)]" />
      <ellipse cx="25" cy="36" rx="3.5" ry="2.4" className="fill-[var(--pp-ink)]" />
      {/* Head. */}
      <circle cx="11.5" cy="8" r="4" className="fill-[var(--pp-ink)]" />
      <circle cx="28.5" cy="8" r="4" className="fill-[var(--pp-ink)]" />
      <circle cx={20 + (side ? 1 : 0)} cy="15" r="10.5" className="fill-[var(--pp-fur)] stroke-[var(--pp-fur-shade)]" strokeWidth="0.8" />
      {!back && (
        <g transform={`translate(${look} 0)`}>
          <ellipse cx="15.5" cy="15" rx="3.2" ry="4" transform="rotate(-20 15.5 15)" className="fill-[var(--pp-ink)]" />
          <ellipse cx="24.5" cy="15" rx="3.2" ry="4" transform="rotate(20 24.5 15)" className="fill-[var(--pp-ink)]" />
          <circle cx="16" cy="15" r="1.3" className="fill-white" />
          <circle cx="24" cy="15" r="1.3" className="fill-white" />
          <ellipse cx="20" cy="19.5" rx="1.8" ry="1.2" className="fill-[var(--pp-ink)]" />
          <circle cx="13" cy="20" r="1.6" className="fill-[var(--pp-blush)]" />
          <circle cx="27" cy="20" r="1.6" className="fill-[var(--pp-blush)]" />
        </g>
      )}
      {back && <path d="M12 21 q8 4 16 0" strokeWidth="1" className="fill-none stroke-[var(--pp-fur-shade)]" />}
      {/* A green scarf. */}
      <path d="M11 24 q9 4 18 0 v2.5 q-9 4 -18 0 z" className="fill-[var(--pp-scarf)]" />
    </svg>
  );
}

export function Basket({ home }: { home: boolean }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <ellipse cx="20" cy="36" rx="14" ry="3" className="fill-black/25" />
      <rect x="5" y="8" width="30" height="27" rx="6" className="fill-[var(--pp-basket)] stroke-[var(--pp-basket-dark)]" strokeWidth="1.4" />
      {/* Weave. */}
      {[12, 18, 24, 30].map((y) => (
        <path key={y} d={`M6 ${y} H34`} strokeWidth="1.2" className="stroke-[var(--pp-basket-dark)]/60" />
      ))}
      {[11, 17, 23, 29].map((x, i) => (
        <path key={x} d={`M${x} 9 V34`} strokeWidth="2.4" strokeDasharray="3 3" strokeDashoffset={i % 2 ? 3 : 0} className="stroke-[var(--pp-basket-light)]" />
      ))}
      {/* Lid. */}
      <rect x="3" y="5" width="34" height="7" rx="3.5" className="fill-[var(--pp-basket-light)] stroke-[var(--pp-basket-dark)]" strokeWidth="1.2" />
      <rect x="16" y="2" width="8" height="4" rx="2" className="fill-[var(--pp-basket-dark)]" />
      {home && (
        <>
          <rect x="5" y="8" width="30" height="27" rx="6" className="fill-[var(--pp-gold)]/30" />
          <path d="M14 22 l4 4 l8 -9" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="fill-none stroke-[var(--pp-gold)]" />
        </>
      )}
    </svg>
  );
}

export function Mat() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M20 4 A16 16 0 1 1 19.9 4 L20 20 Z" className="fill-[var(--pp-pad)] stroke-[var(--pp-pad-dark)]" strokeWidth="1.2" />
      <path d="M20 20 L34 12" strokeWidth="1.2" className="stroke-[var(--pp-pad-dark)]" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="20" cy="14" rx="3.4" ry="6" transform={`rotate(${a} 20 20)`} className="fill-[var(--pp-lotus)]" />
      ))}
      <circle cx="20" cy="20" r="3" className="fill-[var(--pp-gold)]" />
    </svg>
  );
}
