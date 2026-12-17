export function PandaCamThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="10" y="22" width="100" height="72" rx="16" className="fill-foreground" />
      <rect x="40" y="12" width="40" height="16" rx="6" className="fill-foreground" />
      <circle cx="60" cy="58" r="27" className="fill-background" />
      <circle cx="42" cy="36" r="9" className="fill-foreground stroke-background" strokeWidth="2" />
      <circle cx="78" cy="36" r="9" className="fill-foreground stroke-background" strokeWidth="2" />
      <circle cx="60" cy="60" r="21" className="fill-background" />
      <ellipse cx="51" cy="56" rx="6" ry="4.5" transform="rotate(-25 51 56)" className="fill-foreground" />
      <ellipse cx="69" cy="56" rx="6" ry="4.5" transform="rotate(25 69 56)" className="fill-foreground" />
      <circle cx="52" cy="55" r="1.6" className="fill-background" />
      <circle cx="68" cy="55" r="1.6" className="fill-background" />
      <path d="M57 64 Q60 62 63 64 Q61 67.5 60 67.5 Q59 67.5 57 64 Z" className="fill-foreground" />
      <ellipse cx="46" cy="66" rx="4" ry="2.5" className="fill-highlight" opacity="0.6" />
      <ellipse cx="74" cy="66" rx="4" ry="2.5" className="fill-highlight" opacity="0.6" />
      <circle cx="96" cy="32" r="4" className="fill-player-1" />
    </svg>
  );
}
