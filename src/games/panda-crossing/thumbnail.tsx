/** Catalog picture: a road with a car, a river with a log, and the panda in between. */
export function PandaCrossingThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <clipPath id="pc2-thumb">
        <rect x="4" y="6" width="112" height="92" rx="14" />
      </clipPath>
      <g clipPath="url(#pc2-thumb)">
        <rect x="4" y="6" width="112" height="92" className="fill-[var(--pc2-grass)]" />
        <rect x="4" y="18" width="112" height="22" className="fill-[var(--pc2-water)]" />
        <rect x="58" y="22" width="44" height="14" rx="6" className="fill-[var(--pc2-log)]" />
        <rect x="4" y="62" width="112" height="22" className="fill-[var(--pc2-road)]" />
        <rect x="18" y="66" width="30" height="14" rx="5" className="fill-[var(--pc2-car-1)]" />
        <rect x="40" y="68" width="5" height="10" className="fill-white/70" />
        <g transform="translate(70 50)">
          <circle cx="-6" cy="-8" r="3" className="fill-[var(--pc2-ink)]" />
          <circle cx="6" cy="-8" r="3" className="fill-[var(--pc2-ink)]" />
          <ellipse cx="0" cy="3" rx="8" ry="8.5" className="fill-[var(--pc2-fur)]" />
          <circle cx="0" cy="-4" r="7" className="fill-[var(--pc2-fur)]" />
          <ellipse cx="-2.6" cy="-5" rx="1.8" ry="2.3" className="fill-[var(--pc2-ink)]" />
          <ellipse cx="2.6" cy="-5" rx="1.8" ry="2.3" className="fill-[var(--pc2-ink)]" />
        </g>
      </g>
    </svg>
  );
}
