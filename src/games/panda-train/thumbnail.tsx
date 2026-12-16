export function PandaTrainThumbnail({ className }: { className?: string }) {
  const pandas: [number, number, number][] = [
    [82, 52, 9],
    [66, 52, 7.5],
    [51, 52, 7.5],
    [36, 52, 7.5],
    [36, 68, 7.5],
  ];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect
        x="4"
        y="8"
        width="112"
        height="88"
        rx="14"
        className="fill-[var(--pt-grass-1)]"
      />
      <rect
        x="4"
        y="8"
        width="112"
        height="88"
        rx="14"
        strokeWidth="4"
        className="fill-none stroke-[var(--pt-fence)]"
      />
      <path
        d="M36 68 L36 52 L82 52"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="fill-none stroke-[var(--pt-ink)]"
      />
      {[...pandas].reverse().map(([x, y, r]) => (
        <g key={`${x}-${y}`}>
          <circle
            cx={x - r * 0.66}
            cy={y - r * 0.66}
            r={r * 0.38}
            className="fill-[var(--pt-ink)]"
          />
          <circle
            cx={x + r * 0.66}
            cy={y - r * 0.66}
            r={r * 0.38}
            className="fill-[var(--pt-ink)]"
          />
          <circle
            cx={x}
            cy={y}
            r={r}
            strokeWidth="0.8"
            className="fill-[var(--pt-fur)] stroke-[var(--pt-ink)]"
          />
          <ellipse
            cx={x - r * 0.38}
            cy={y}
            rx={r * 0.22}
            ry={r * 0.3}
            className="fill-[var(--pt-ink)]"
          />
          <ellipse
            cx={x + r * 0.38}
            cy={y}
            rx={r * 0.22}
            ry={r * 0.3}
            className="fill-[var(--pt-ink)]"
          />
        </g>
      ))}
      <ellipse
        cx="82"
        cy="60"
        rx="7"
        ry="2.4"
        className="fill-[var(--pt-scarf)]"
      />
      <rect
        x="99"
        y="40"
        width="4"
        height="16"
        rx="2"
        className="fill-[var(--pt-shoot)]"
      />
      <ellipse
        cx="105"
        cy="43"
        rx="5"
        ry="1.8"
        transform="rotate(-30 105 43)"
        className="fill-[var(--pt-shoot)]"
      />
    </svg>
  );
}
