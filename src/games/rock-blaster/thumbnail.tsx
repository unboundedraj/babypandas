export function RockBlasterThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect
        x="4"
        y="10"
        width="112"
        height="84"
        rx="14"
        className="fill-[var(--rb-space)]"
      />
      {[
        [18, 24],
        [96, 20],
        [104, 78],
        [30, 84],
        [70, 30],
      ].map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="1"
          className="fill-[var(--rb-star)]"
        />
      ))}
      <path
        d="M78 40 l10 -4 l9 6 l1 11 l-8 8 l-11 -1 l-6 -9 z"
        strokeWidth={2}
        strokeLinejoin="round"
        className="fill-none stroke-[var(--rb-rock-2)]"
      />
      <path
        d="M22 60 l7 -3 l6 4 l0 7 l-6 5 l-7 -2 l-3 -6 z"
        strokeWidth={2}
        strokeLinejoin="round"
        className="fill-none stroke-[var(--rb-rock-3)]"
      />
      <path
        d="M90 74 l5 -2 l4 3 l-1 5 l-5 2 l-4 -3 z"
        strokeWidth={2}
        strokeLinejoin="round"
        className="fill-none stroke-[var(--rb-rock-4)]"
      />
      <g transform="translate(52 62) rotate(-35)">
        <path
          d="M0 -12 L8 8 L0 4 L-8 8 Z"
          strokeWidth={2.2}
          strokeLinejoin="round"
          className="fill-[var(--rb-space)] stroke-[var(--rb-ship-1)]"
        />
        <circle cx="-8" cy="7" r="2.6" className="fill-[var(--rb-ship-1)]" />
        <circle cx="8" cy="7" r="2.6" className="fill-[var(--rb-ship-1)]" />
        <path d="M-3 7 L0 16 L3 7" className="fill-[var(--rb-flame)]" />
      </g>
      <line
        x1="60"
        y1="50"
        x2="72"
        y2="42"
        strokeWidth={2.4}
        strokeLinecap="round"
        className="stroke-[var(--rb-shot)]"
      />
    </svg>
  );
}
