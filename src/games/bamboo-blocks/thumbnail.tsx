/** Catalog picture: a wooden well with a stack of jade and lacquer blocks and one falling. */
export function BambooBlocksThumbnail({ className }: { className?: string }) {
  const cell = (x: number, y: number, c: string) => <rect key={`${x}-${y}`} x={34 + x * 10} y={14 + y * 10} width="9" height="9" rx="2" className={c} />;
  const stack: [number, number, string][] = [
    [0, 7, "fill-[var(--bb-z)]"], [1, 7, "fill-[var(--bb-z)]"], [2, 7, "fill-[var(--bb-o)]"], [3, 7, "fill-[var(--bb-o)]"], [4, 7, "fill-[var(--bb-s)]"], [6, 7, "fill-[var(--bb-j)]"], [7, 7, "fill-[var(--bb-j)]"], [8, 7, "fill-[var(--bb-l)]"], [9, 7, "fill-[var(--bb-l)]"],
    [0, 6, "fill-[var(--bb-t)]"], [1, 6, "fill-[var(--bb-z)]"], [2, 6, "fill-[var(--bb-o)]"], [3, 6, "fill-[var(--bb-o)]"], [4, 6, "fill-[var(--bb-s)]"], [5, 6, "fill-[var(--bb-s)]"], [7, 6, "fill-[var(--bb-j)]"], [8, 6, "fill-[var(--bb-l)]"],
    [0, 5, "fill-[var(--bb-t)]"], [1, 5, "fill-[var(--bb-t)]"], [8, 5, "fill-[var(--bb-l)]"],
    [5, 1, "fill-[var(--bb-i)]"], [5, 2, "fill-[var(--bb-i)]"], [5, 3, "fill-[var(--bb-i)]"], [5, 4, "fill-[var(--bb-i)]"],
  ];
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--bb-bg-top)]" />
      <path d="M14 98 L20 6 M24 98 L28 6 M98 98 L94 6" strokeWidth="5" className="stroke-[var(--bb-bamboo)]" />
      <rect x="29" y="9" width="110" height="91" rx="6" transform="scale(0.565 1) translate(25 0)" className="fill-[var(--bb-frame)]" />
      <rect x="33" y="13" width="101" height="81" rx="2" className="fill-[var(--bb-well)]" transform="translate(0 0)" />
      {stack.map(([x, y, c]) => cell(x, y, c))}
    </svg>
  );
}
