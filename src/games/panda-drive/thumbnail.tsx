/** Catalog picture: the bamboo buggy cresting a hill, a coin and a fuel can ahead. */
export function PandaDriveThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <clipPath id="pv-thumb">
        <rect x="4" y="6" width="112" height="92" rx="14" />
      </clipPath>
      <g clipPath="url(#pv-thumb)">
        <rect x="4" y="6" width="112" height="92" className="fill-[var(--pv-sky-top)]" />
        <path d="M0 74 Q30 50 60 62 T124 48 V104 H0 Z" className="fill-[var(--pv-dirt)]" />
        <path d="M0 74 Q30 50 60 62 T124 48" strokeWidth="6" className="fill-none stroke-[var(--pv-grass)]" />
        <g transform="translate(36 52) rotate(-12)">
          <rect x="-16" y="-6" width="32" height="5" rx="2.5" className="fill-[var(--pv-bamboo)]" />
          <rect x="-16" y="0" width="32" height="5" rx="2.5" className="fill-[var(--pv-bamboo)]" />
          <circle cx="-4" cy="-16" r="3" className="fill-[var(--pv-ink)]" />
          <circle cx="6" cy="-16" r="3" className="fill-[var(--pv-ink)]" />
          <circle cx="1" cy="-12" r="6" className="fill-[var(--pv-fur)]" />
          <circle cx="-12" cy="8" r="6" className="fill-[var(--pv-ink)]" />
          <circle cx="12" cy="8" r="6" className="fill-[var(--pv-ink)]" />
        </g>
        <circle cx="78" cy="44" r="5" className="fill-[var(--pv-gold)]" />
        <rect x="94" y="30" width="9" height="12" rx="2" className="fill-[var(--pv-red)]" />
      </g>
    </svg>
  );
}
