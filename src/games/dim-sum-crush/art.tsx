/** Dim Sum Crush pieces (viewBox 48 × 48), drawn for the game. Colours from `--dc-*` tokens. */
import type { Special } from "./engine";

const shine = <ellipse cx="17" cy="15" rx="6" ry="3.5" transform="rotate(-25 17 15)" className="fill-white/55" />;

export function Piece({ kind, special }: { kind: number; special: Special }) {
  if (special === "rainbow") {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id="dc-rainbow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f26d6d" />
            <stop offset="0.25" stopColor="#f2c14e" />
            <stop offset="0.5" stopColor="#6cc56c" />
            <stop offset="0.75" stopColor="#5b9df0" />
            <stop offset="1" stopColor="#b27ae6" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r="19" fill="url(#dc-rainbow)" />
        <circle cx="24" cy="24" r="14" strokeWidth="2" className="fill-none stroke-white/70" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <ellipse key={i} cx={24 + Math.cos((i / 8) * Math.PI * 2) * 8} cy={24 + Math.sin((i / 8) * Math.PI * 2) * 8} rx="3" ry="1.6" transform={`rotate(${(i / 8) * 360} ${24 + Math.cos((i / 8) * Math.PI * 2) * 8} ${24 + Math.sin((i / 8) * Math.PI * 2) * 8})`} className="fill-white/60" />
        ))}
        {shine}
      </svg>
    );
  }
  const body = (() => {
    switch (kind) {
      case 0: // Dumpling: a crescent with pleats.
        return (
          <>
            <path d="M6 30 C8 14 40 14 42 30 C36 38 12 38 6 30 Z" className="fill-[var(--dc-dough)] stroke-[var(--dc-dough-shade)]" strokeWidth="1.5" />
            {[12, 18, 24, 30, 36].map((x) => (
              <path key={x} d={`M${x} 18 q2 4 0 8`} strokeWidth="1.6" strokeLinecap="round" className="fill-none stroke-[var(--dc-dough-shade)]" />
            ))}
          </>
        );
      case 1: // Bao: a pink peach-shaped bun with a leaf.
        return (
          <>
            <path d="M24 8 C34 12 42 22 40 32 C38 40 30 42 24 42 C18 42 10 40 8 32 C6 22 14 12 24 8 Z" className="fill-[var(--dc-bao)] stroke-[var(--dc-bao-shade)]" strokeWidth="1.5" />
            <path d="M24 10 Q21 24 24 40" strokeWidth="1.6" strokeLinecap="round" className="fill-none stroke-[var(--dc-bao-shade)]" />
            <path d="M24 9 C18 4 12 6 10 10 C15 12 20 12 24 9 Z" className="fill-[var(--dc-leaf)]" />
          </>
        );
      case 2: // Egg tart: fluted crust round glossy custard.
        return (
          <>
            <circle cx="24" cy="25" r="19" className="fill-[var(--dc-crust)]" />
            {Array.from({ length: 16 }, (_, i) => (
              <circle key={i} cx={24 + Math.cos((i / 16) * Math.PI * 2) * 18.5} cy={25 + Math.sin((i / 16) * Math.PI * 2) * 18.5} r="2.4" className="fill-[var(--dc-crust)]" />
            ))}
            <circle cx="24" cy="25" r="13" className="fill-[var(--dc-custard)]" />
            <ellipse cx="20" cy="22" rx="3" ry="1.6" className="fill-[var(--dc-crust)]/50" />
          </>
        );
      case 3: // Sesame ball.
        return (
          <>
            <circle cx="24" cy="25" r="18" className="fill-[var(--dc-sesame)]" />
            {Array.from({ length: 18 }, (_, i) => (
              <ellipse key={i} cx={24 + Math.cos(i * 2.4) * (4 + (i % 4) * 3.5)} cy={25 + Math.sin(i * 2.4) * (4 + (i % 4) * 3.5)} rx="1.6" ry="0.8" transform={`rotate(${i * 40} ${24 + Math.cos(i * 2.4) * (4 + (i % 4) * 3.5)} ${25 + Math.sin(i * 2.4) * (4 + (i % 4) * 3.5)})`} className="fill-[var(--dc-dough)]" />
            ))}
          </>
        );
      case 4: // Shumai: yellow wrapper, pink filling, orange roe.
        return (
          <>
            <rect x="9" y="14" width="30" height="26" rx="8" className="fill-[var(--dc-shumai)]" />
            <ellipse cx="24" cy="16" rx="15" ry="6" className="fill-[var(--dc-filling)]" />
            <circle cx="24" cy="15" r="3.2" className="fill-[var(--dc-roe)]" />
            <path d="M12 22 q3 8 0 14 M36 22 q-3 8 0 14" strokeWidth="1.5" className="fill-none stroke-[var(--dc-crust)]" />
          </>
        );
      default: // Spring roll: a golden crispy roll.
        return (
          <g transform="rotate(-30 24 24)">
            <rect x="6" y="16" width="36" height="16" rx="8" className="fill-[var(--dc-roll)]" />
            {[13, 20, 27, 34].map((x) => (
              <path key={x} d={`M${x} 17 q-3 7 0 14`} strokeWidth="1.4" className="fill-none stroke-[var(--dc-crust)]" />
            ))}
            <ellipse cx="40" cy="24" rx="3" ry="7" className="fill-[var(--dc-filling)]" />
          </g>
        );
    }
  })();
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      {body}
      {shine}
      {special === "row" && <path d="M2 21 H46 M2 27 H46" strokeWidth="3" strokeLinecap="round" className="stroke-white/90" />}
      {special === "col" && <path d="M21 2 V46 M27 2 V46" strokeWidth="3" strokeLinecap="round" className="stroke-white/90" />}
      {special === "bomb" && (
        <>
          <circle cx="24" cy="24" r="21" strokeWidth="3" strokeDasharray="4 3" className="fill-none stroke-[var(--dc-red)]" />
          <circle cx="24" cy="24" r="5" className="fill-[var(--dc-red)]" />
        </>
      )}
    </svg>
  );
}
