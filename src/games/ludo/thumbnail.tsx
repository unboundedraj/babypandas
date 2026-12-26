export function LudoThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="10" y="2" width="100" height="100" rx="12" className="fill-[var(--lu-board)]" />
      <rect x="14" y="6" width="38" height="38" rx="6" className="fill-player-1" />
      <rect x="68" y="6" width="38" height="38" rx="6" className="fill-player-2" />
      <rect x="68" y="60" width="38" height="38" rx="6" className="fill-player-3" />
      <rect x="14" y="60" width="38" height="38" rx="6" className="fill-player-4" />
      <path d="M52 44H68L60 52Z" className="fill-player-2" />
      <path d="M68 44V60L60 52Z" className="fill-player-3" />
      <path d="M52 60H68L60 52Z" className="fill-player-4" />
      <path d="M52 44V60L60 52Z" className="fill-player-1" />
      {[
        [27, 19],
        [39, 31],
        [81, 19],
        [93, 31],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="5" strokeWidth="1.5" className="fill-[var(--lu-board)] stroke-[var(--lu-ink)]" />
      ))}
      <g transform="translate(60 80)">
        <rect x="-9" y="-9" width="18" height="18" rx="4" strokeWidth="1.5" className="fill-card stroke-[var(--lu-ink)]" />
        {[
          [-4, -4],
          [4, -4],
          [-4, 0],
          [4, 0],
          [-4, 4],
          [4, 4],
        ].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" className="fill-highlight" />
        ))}
      </g>
    </svg>
  );
}
