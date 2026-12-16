export function PandaSmashThumbnail({ className }: { className?: string }) {
  const bricks: [number, number, string][] = [];
  const colors = [
    "fill-[var(--ps-brick-1)]",
    "fill-[var(--ps-brick-2)]",
    "fill-[var(--ps-brick-3)]",
    "fill-[var(--ps-brick-4)]",
  ];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 6; c++)
      if (!(r === 2 && (c === 2 || c === 3)))
        bricks.push([14 + c * 15.5, 16 + r * 9, colors[(r + c) % 4]]);
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect
        x="4"
        y="6"
        width="112"
        height="92"
        rx="14"
        className="fill-[var(--ps-sky-top)]"
      />
      {bricks.map(([x, y, cls]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="13.5"
          height="7"
          rx="2"
          className={cls}
        />
      ))}
      <circle
        cx="70"
        cy="58"
        r="4.5"
        strokeWidth="1"
        className="fill-[var(--ps-fur)] stroke-[var(--ps-ink)]"
      />
      <circle cx="67.5" cy="54.5" r="1.6" className="fill-[var(--ps-ink)]" />
      <circle cx="72.5" cy="54.5" r="1.6" className="fill-[var(--ps-ink)]" />
      <rect
        x="38"
        y="84"
        width="40"
        height="7"
        rx="3.5"
        className="fill-[var(--ps-bamboo)]"
      />
      <circle cx="52" cy="76" r="3" className="fill-[var(--ps-ink)]" />
      <circle cx="64" cy="76" r="3" className="fill-[var(--ps-ink)]" />
      <ellipse
        cx="58"
        cy="80"
        rx="7.5"
        ry="6.5"
        strokeWidth="1"
        className="fill-[var(--ps-fur)] stroke-[var(--ps-ink)]"
      />
      <ellipse
        cx="55"
        cy="79.5"
        rx="1.8"
        ry="2.4"
        className="fill-[var(--ps-ink)]"
      />
      <ellipse
        cx="61"
        cy="79.5"
        rx="1.8"
        ry="2.4"
        className="fill-[var(--ps-ink)]"
      />
    </svg>
  );
}
