/** Catalog picture: a mown green with rails, a bumper, a flag and a ball. */
export function PandaPuttThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--pg-rough)]" />
      <path d="M22 90 H70 V44 H100 V14 H22 Z" strokeWidth="4" strokeLinejoin="round" className="fill-[var(--pg-green)] stroke-[var(--pg-rail)]" />
      <path d="M24 30 H98 M24 46 H68 M24 62 H68 M24 78 H68" strokeWidth="6" className="stroke-[var(--pg-green-light)]" />
      <rect x="30" y="50" width="26" height="14" rx="5" className="fill-[var(--pg-sand)]" />
      <circle cx="52" cy="36" r="6" strokeWidth="1.5" className="fill-[var(--pg-bumper)] stroke-[var(--pg-gold)]" />
      <circle cx="86" cy="26" r="4" className="fill-[#1b1f18]" />
      <path d="M86 26 V8" strokeWidth="1.6" className="stroke-white" />
      <path d="M86.5 8 q6 1 10 4 q-5 3 -10 4 z" className="fill-[var(--pg-flag)]" />
      <circle cx="38" cy="80" r="3.5" className="fill-white" />
    </svg>
  );
}
