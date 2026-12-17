export function CheckersThumbnail({ className }: { className?: string }) {
  const cells = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++)
      cells.push(
        <rect
          key={`${r}-${c}`}
          x={24 + c * 18}
          y={16 + r * 18}
          width="18"
          height="18"
          className={
            (r + c) % 2 ? "fill-[var(--ck-dark)]" : "fill-[var(--ck-light)]"
          }
        />,
      );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect
        x="20"
        y="12"
        width="80"
        height="80"
        rx="6"
        className="fill-[var(--ck-frame)]"
      />
      {cells}
      <circle cx="51" cy="25" r="7" className="fill-player-2" />
      <circle cx="87" cy="25" r="7" className="fill-player-2" />
      <circle cx="69" cy="43" r="7" className="fill-player-2" />
      <circle cx="51" cy="61" r="7" className="fill-player-1" />
      <circle cx="33" cy="79" r="7" className="fill-player-1" />
      <circle cx="69" cy="79" r="7" className="fill-player-1" />
      <path
        d="M46 63 l-2 -5 l3.5 2.5 l3.5 -4 l3.5 4 l3.5 -2.5 l-2 5 z"
        className="fill-white"
      />
    </svg>
  );
}
