export function SnakesAndLaddersThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="10" y="2" width="100" height="100" rx="10" className="fill-[var(--sn-frame)]" />
      {Array.from({ length: 25 }, (_, i) => (
        <rect key={i} x={14 + (i % 5) * 18.4} y={6 + Math.floor(i / 5) * 18.4} width="18.4" height="18.4" className={(Math.floor(i / 5) + i) % 2 ? "fill-[var(--sn-a)]" : "fill-[var(--sn-b)]"} />
      ))}
      <g strokeLinecap="round" className="stroke-[var(--sn-ladder)]">
        <path d="M28 88L56 26M38 92L66 30" strokeWidth="3" />
        <path d="M33 78L42 82M38 67L47 71M43 56L52 60M48 45L57 49M53 34L62 38" strokeWidth="2.2" />
      </g>
      <path d="M88 18C104 36 70 50 86 66S74 88 92 92" strokeWidth="7" strokeLinecap="round" className="fill-none stroke-[var(--sn-snake-1)]" />
      <ellipse cx="88" cy="18" rx="6" ry="5" className="fill-[var(--sn-snake-1)]" />
      <circle cx="86" cy="17" r="1.2" className="fill-[var(--sn-ink)]" />
      <circle cx="90" cy="17" r="1.2" className="fill-[var(--sn-ink)]" />
    </svg>
  );
}
