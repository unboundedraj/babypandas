/** Catalog picture: an air-hockey table with two mallets and the puck. */
export function PandaPuckThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="22" y="4" width="76" height="96" rx="14" className="fill-[var(--pk-rail)]" />
      <rect x="27" y="9" width="66" height="86" rx="10" className="fill-[var(--pk-surface)]" />
      <rect x="47" y="7" width="26" height="4" className="fill-[var(--pk-goal)]" />
      <rect x="47" y="93" width="26" height="4" className="fill-[var(--pk-goal)]" />
      <path d="M27 52 H93" strokeWidth="2" className="stroke-[var(--pk-line)]" />
      <circle cx="60" cy="52" r="10" strokeWidth="2" className="fill-none stroke-[var(--pk-line)]" />
      <circle cx="60" cy="24" r="9" className="fill-player-2" />
      <circle cx="52" cy="78" r="9" className="fill-player-1" />
      <circle cx="70" cy="58" r="5" className="fill-[var(--pk-puck)]" />
    </svg>
  );
}
