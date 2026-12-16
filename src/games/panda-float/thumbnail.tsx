export function PandaFloatThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect
        x="4"
        y="6"
        width="112"
        height="92"
        rx="14"
        className="fill-[var(--pf-day-top)]"
      />
      <circle cx="26" cy="30" r="8" className="fill-[var(--pf-cloud)]" />
      <circle cx="36" cy="26" r="10" className="fill-[var(--pf-cloud)]" />
      <circle cx="46" cy="30" r="7" className="fill-[var(--pf-cloud)]" />
      <rect
        x="4"
        y="54"
        width="34"
        height="8"
        rx="4"
        className="fill-[var(--pf-bamboo)]"
      />
      <rect
        x="84"
        y="54"
        width="32"
        height="8"
        rx="4"
        className="fill-[var(--pf-bamboo)]"
      />
      <path
        d="M61 52 Q58 64 60 74"
        strokeWidth="1"
        className="fill-none stroke-[var(--pf-ink)]"
      />
      <ellipse
        cx="61"
        cy="40"
        rx="11"
        ry="12.5"
        className="fill-[var(--pf-balloon)]"
      />
      <ellipse cx="57" cy="35" rx="2.5" ry="4.5" className="fill-white/50" />
      <circle cx="54" cy="72" r="3" className="fill-[var(--pf-ink)]" />
      <circle cx="66" cy="72" r="3" className="fill-[var(--pf-ink)]" />
      <ellipse
        cx="60"
        cy="77"
        rx="8"
        ry="7"
        strokeWidth="0.8"
        className="fill-[var(--pf-fur)] stroke-[var(--pf-ink)]"
      />
      <ellipse
        cx="57"
        cy="76.5"
        rx="2"
        ry="2.6"
        className="fill-[var(--pf-ink)]"
      />
      <ellipse
        cx="63"
        cy="76.5"
        rx="2"
        ry="2.6"
        className="fill-[var(--pf-ink)]"
      />
      <ellipse cx="60" cy="88" rx="7" ry="6" className="fill-[var(--pf-fur)]" />
      <ellipse
        cx="60"
        cy="84.5"
        rx="7.5"
        ry="2.6"
        className="fill-[var(--pf-ink)]"
      />
      <ellipse
        cx="92"
        cy="30"
        rx="7"
        ry="5.5"
        className="fill-[var(--pf-bird)]"
      />
      <path d="M98 29 l5 1.5 l-5 1.5 z" className="fill-[#ff7a3d]" />
    </svg>
  );
}
