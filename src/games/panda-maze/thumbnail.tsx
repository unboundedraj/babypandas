export function PandaMazeThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--pm-stone-dark)]" />
      {/* Hedges. */}
      <g className="fill-[var(--pm-hedge)] stroke-[var(--pm-hedge-dark)]" strokeWidth="1.5">
        <rect x="16" y="20" width="30" height="12" rx="5" />
        <rect x="74" y="20" width="30" height="12" rx="5" />
        <rect x="16" y="72" width="30" height="12" rx="5" />
        <rect x="74" y="72" width="30" height="12" rx="5" />
        <rect x="54" y="38" width="12" height="28" rx="5" />
      </g>
      {/* Shoots. */}
      {[22, 32, 42, 78, 88, 98].map((x) => (
        <circle key={x} cx={x} cy="52" r="1.8" className="fill-[var(--pm-shoot)]" />
      ))}
      <circle cx="100" cy="52" r="4.5" className="fill-[var(--pm-lantern)]" />
      {/* The panda, munching. */}
      <g transform="translate(30 52)">
        <circle cx="-6" cy="-7" r="3.4" className="fill-[var(--pm-ink)]" />
        <circle cx="6" cy="-7" r="3.4" className="fill-[var(--pm-ink)]" />
        <circle r="9" className="fill-[var(--pm-fur)]" />
        <ellipse cx="-3.4" cy="-1" rx="2.2" ry="3" transform="rotate(30 -3.4 -1)" className="fill-[var(--pm-ink)]" />
        <ellipse cx="3.8" cy="-1" rx="2.2" ry="3" transform="rotate(-30 3.8 -1)" className="fill-[var(--pm-ink)]" />
        <ellipse cx="3" cy="4.5" rx="2.4" ry="1.8" className="fill-[var(--pm-lacquer)]" />
      </g>
      {/* The fox, giving chase. */}
      <g transform="translate(66 52)">
        <path d="M-4 -6 L-9 -12 L-9 -3 Z M4 -6 L9 -12 L9 -3 Z" className="fill-[var(--pm-fox-dark)]" />
        <path d="M-9 -2 Q-8 -9 0 -9 Q8 -9 9 -2 Q6 7 0 9 Q-6 7 -9 -2 Z" className="fill-[var(--pm-fox)]" />
        <circle cx="-3.4" cy="-2" r="1.8" className="fill-[var(--pm-fur)]" />
        <circle cx="3.4" cy="-2" r="1.8" className="fill-[var(--pm-fur)]" />
        <circle cx="-4.2" cy="-2" r="0.9" className="fill-[var(--pm-ink)]" />
        <circle cx="2.6" cy="-2" r="0.9" className="fill-[var(--pm-ink)]" />
      </g>
    </svg>
  );
}
