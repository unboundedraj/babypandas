/** Catalog picture: a steamer with a pile of dim sum and a panda bun on top. */
export function DumplingDropThumbnail({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="14" y="6" width="92" height="92" rx="14" className="fill-[var(--dd-bamboo)]" />
      <rect x="14" y="56" width="92" height="42" rx="10" className="fill-[var(--dd-paper)]" />
      <path d="M14 30 H106" strokeWidth="2" strokeDasharray="5 4" className="stroke-[var(--dd-red)]" />
      <circle cx="30" cy="86" r="9" className="fill-[var(--dd-green)]" />
      <circle cx="50" cy="83" r="12" className="fill-[var(--dd-gold)]" />
      <circle cx="78" cy="80" r="16" className="fill-[var(--dd-dough)] stroke-[var(--dd-dough-shade)]" strokeWidth="1.5" />
      <circle cx="58" cy="54" r="17" className="fill-[var(--dd-dough)] stroke-[var(--dd-dough-shade)]" strokeWidth="1.5" />
      <circle cx="48" cy="42" r="4.5" className="fill-[var(--dd-ink)]" />
      <circle cx="68" cy="42" r="4.5" className="fill-[var(--dd-ink)]" />
      <ellipse cx="52.5" cy="53" rx="3" ry="4" className="fill-[var(--dd-ink)]" />
      <ellipse cx="63.5" cy="53" rx="3" ry="4" className="fill-[var(--dd-ink)]" />
      <ellipse cx="58" cy="59" rx="2" ry="1.4" className="fill-[var(--dd-ink)]" />
    </svg>
  );
}
