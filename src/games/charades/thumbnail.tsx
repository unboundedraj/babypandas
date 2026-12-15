export function CharadesThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      {/* clapperboard */}
      <rect x="14" y="42" width="72" height="50" rx="9" className="fill-foreground/80" />
      <rect x="22" y="56" width="40" height="5" rx="2.5" className="fill-background/70" />
      <rect x="22" y="67" width="28" height="5" rx="2.5" className="fill-background/50" />
      <rect x="22" y="78" width="34" height="5" rx="2.5" className="fill-background/50" />
      <g transform="rotate(-14 16 40)">
        <rect x="14" y="26" width="72" height="13" rx="4" className="fill-foreground/80" />
        <path d="M26 26h10l-8 13h-10zM48 26h10l-8 13h-10zM70 26h10l-8 13h-10z" className="fill-background/80" />
      </g>
      {/* timer */}
      <circle cx="90" cy="34" r="19" className="fill-card stroke-highlight" strokeWidth={4} />
      <path d="M90 34V22" className="stroke-highlight" strokeWidth={4} strokeLinecap="round" />
      <path d="M90 34l8 5" className="stroke-primary" strokeWidth={4} strokeLinecap="round" />
      <rect x="85" y="9" width="10" height="5" rx="2.5" className="fill-highlight" />
    </svg>
  );
}
