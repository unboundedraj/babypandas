/**
 * Memory Match's card art: eighteen hand-drawn pictures and the card back, in
 * SVG with soft gradients. Colours are `--mm-*` tokens (the cards are
 * physical things, so they look the same in both themes). `CardDefs` holds
 * the shared gradients and must be on the page once.
 */

const stop = (offset: string, token: string, opacity?: number) => (
  <stop offset={offset} style={{ stopColor: `var(--mm-${token})`, stopOpacity: opacity }} />
);

/** Shared gradients, referenced by id from every card. Render once per page. */
export function CardDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mm-red" x1="0" y1="0" x2="1" y2="1">
          {stop("0", "red-light")}
          {stop("0.55", "red")}
          {stop("1", "red-dark")}
        </linearGradient>
        <linearGradient id="mm-gold" x1="0" y1="0" x2="1" y2="1">
          {stop("0", "gold-light")}
          {stop("0.5", "gold")}
          {stop("1", "gold-dark")}
        </linearGradient>
        <linearGradient id="mm-jade" x1="0" y1="0" x2="1" y2="1">
          {stop("0", "jade-light")}
          {stop("1", "jade")}
        </linearGradient>
        <linearGradient id="mm-leaf" x1="0" y1="0" x2="1" y2="1">
          {stop("0", "leaf-light")}
          {stop("1", "leaf-dark")}
        </linearGradient>
        <linearGradient id="mm-stem" x1="0" y1="0" x2="1" y2="0">
          {stop("0", "leaf-dark")}
          {stop("0.35", "leaf-light")}
          {stop("1", "leaf-dark")}
        </linearGradient>
        <linearGradient id="mm-pink" x1="0" y1="0" x2="0" y2="1">
          {stop("0", "cream")}
          {stop("0.45", "pink")}
          {stop("1", "pink-dark")}
        </linearGradient>
        <linearGradient id="mm-orange" x1="0" y1="0" x2="1" y2="1">
          {stop("0", "orange-light")}
          {stop("1", "orange")}
        </linearGradient>
        <linearGradient id="mm-sky" x1="0" y1="0" x2="0" y2="1">
          {stop("0", "sky-light")}
          {stop("1", "sky")}
        </linearGradient>
        <linearGradient id="mm-wood" x1="0" y1="0" x2="1" y2="0">
          {stop("0", "wood-dark")}
          {stop("0.4", "wood")}
          {stop("1", "wood-dark")}
        </linearGradient>
        <radialGradient id="mm-fur" cx="0.38" cy="0.32" r="0.75">
          {stop("0", "cream")}
          {stop("0.7", "fur")}
          {stop("1", "paper-edge")}
        </radialGradient>
        <radialGradient id="mm-ink" cx="0.35" cy="0.3" r="0.8">
          {stop("0", "ink-light")}
          {stop("1", "ink")}
        </radialGradient>
        <radialGradient id="mm-peach" cx="0.35" cy="0.3" r="0.8">
          {stop("0", "cream")}
          {stop("0.45", "peach")}
          {stop("1", "pink-dark")}
        </radialGradient>
        <radialGradient id="mm-sun" cx="0.4" cy="0.35" r="0.7">
          {stop("0", "red-light")}
          {stop("1", "red")}
        </radialGradient>
        <radialGradient id="mm-glow" cx="0.5" cy="0.5" r="0.5">
          {stop("0", "gold-light", 0.6)}
          {stop("1", "gold-light", 0)}
        </radialGradient>
        <pattern id="mm-lattice" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0 H10 M0 0 V10" style={{ stroke: "var(--mm-gold)" }} strokeWidth="0.5" opacity="0.28" />
        </pattern>
      </defs>
    </svg>
  );
}

const ink = { fill: "var(--mm-ink)" };
const shadow = (cx: number, cy: number, rx: number) => <ellipse cx={cx} cy={cy} rx={rx} ry={rx * 0.16} style={ink} opacity="0.12" />;

function Panda() {
  return (
    <g>
      {shadow(50, 88, 30)}
      <circle cx="29" cy="29" r="11" fill="url(#mm-ink)" />
      <circle cx="71" cy="29" r="11" fill="url(#mm-ink)" />
      <circle cx="29" cy="30" r="5" style={{ fill: "var(--mm-pink-dark)" }} opacity="0.45" />
      <circle cx="71" cy="30" r="5" style={{ fill: "var(--mm-pink-dark)" }} opacity="0.45" />
      <ellipse cx="50" cy="55" rx="31" ry="28" fill="url(#mm-fur)" />
      <ellipse cx="38" cy="52" rx="8" ry="11" transform="rotate(32 38 52)" fill="url(#mm-ink)" />
      <ellipse cx="62" cy="52" rx="8" ry="11" transform="rotate(-32 62 52)" fill="url(#mm-ink)" />
      <circle cx="39" cy="51" r="3.4" style={{ fill: "var(--mm-cream)" }} />
      <circle cx="61" cy="51" r="3.4" style={{ fill: "var(--mm-cream)" }} />
      <circle cx="39.6" cy="51.6" r="2" style={ink} />
      <circle cx="61.6" cy="51.6" r="2" style={ink} />
      <ellipse cx="50" cy="65" rx="10" ry="7" style={{ fill: "var(--mm-cream)" }} opacity="0.7" />
      <ellipse cx="50" cy="62.5" rx="4.2" ry="3" fill="url(#mm-ink)" />
      <path d="M46 67 Q50 70 54 67" fill="none" style={{ stroke: "var(--mm-ink)" }} strokeWidth="1.3" strokeLinecap="round" />
      <ellipse cx="31" cy="65" rx="5" ry="3" style={{ fill: "var(--mm-pink)" }} opacity="0.7" />
      <ellipse cx="69" cy="65" rx="5" ry="3" style={{ fill: "var(--mm-pink)" }} opacity="0.7" />
    </g>
  );
}

function Bamboo() {
  const stalk = (x: number, top: number, w: number) => (
    <g>
      <rect x={x - w / 2} y={top} width={w} height={92 - top} rx={w / 2.6} fill="url(#mm-stem)" />
      {[0.28, 0.55, 0.8].map((t) => (
        <g key={t}>
          <rect x={x - w / 2 - 0.6} y={top + (92 - top) * t} width={w + 1.2} height="2" rx="1" style={{ fill: "var(--mm-leaf-dark)" }} />
          <rect x={x - w / 2} y={top + (92 - top) * t + 2} width={w} height="1" style={{ fill: "var(--mm-leaf-light)" }} opacity="0.7" />
        </g>
      ))}
    </g>
  );
  const leaf = (x: number, y: number, a: number, s = 1) => (
    <path transform={`translate(${x} ${y}) rotate(${a}) scale(${s})`} d="M0 0 C8 -6 20 -6 30 -1 C20 1 9 4 0 0 Z" fill="url(#mm-leaf)" />
  );
  return (
    <g>
      {shadow(50, 92, 32)}
      {stalk(34, 14, 9)}
      {stalk(54, 26, 10)}
      {stalk(70, 8, 8)}
      {leaf(37, 28, -30)}
      {leaf(37, 31, 10, 0.9)}
      {leaf(56, 44, -160, 0.95)}
      {leaf(56, 47, 170, 0.8)}
      {leaf(72, 20, -40, 0.85)}
      {leaf(72, 24, 5, 0.75)}
    </g>
  );
}

function Lantern() {
  return (
    <g>
      <line x1="50" y1="4" x2="50" y2="16" style={{ stroke: "var(--mm-ink)" }} strokeWidth="1.2" />
      <circle cx="50" cy="52" r="40" fill="url(#mm-glow)" />
      <rect x="39" y="15" width="22" height="7" rx="2" fill="url(#mm-gold)" />
      <ellipse cx="50" cy="51" rx="29" ry="30" fill="url(#mm-red)" />
      {[-18, -9, 0, 9, 18].map((dx) => (
        <path key={dx} d={`M${50 + dx * 0.55} 22 Q${50 + dx * 1.5} 51 ${50 + dx * 0.55} 80`} fill="none" style={{ stroke: "var(--mm-red-dark)" }} strokeWidth="1.2" opacity="0.7" />
      ))}
      <ellipse cx="42" cy="40" rx="7" ry="12" style={{ fill: "var(--mm-cream)" }} opacity="0.18" />
      <rect x="39" y="79" width="22" height="7" rx="2" fill="url(#mm-gold)" />
      {[44, 48, 52, 56].map((x) => (
        <line key={x} x1={x} y1="86" x2={x} y2="97" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1.3" />
      ))}
    </g>
  );
}

function Bao() {
  return (
    <g>
      {shadow(50, 84, 34)}
      <path d="M14 70 Q14 82 50 84 Q86 82 86 70 Z" fill="url(#mm-wood)" />
      {[24, 36, 50, 64, 76].map((x) => (
        <line key={x} x1={x} y1="71" x2={x} y2="82" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="1" opacity="0.6" />
      ))}
      <path d="M20 70 C18 48 34 36 50 36 C66 36 82 48 80 70 Z" fill="url(#mm-fur)" />
      {[-4, -2, 0, 2, 4].map((k) => (
        <path key={k} d={`M50 40 Q${50 + k * 3.5} 46 ${50 + k * 7} 54`} fill="none" style={{ stroke: "var(--mm-paper-edge)" }} strokeWidth="1.4" />
      ))}
      <circle cx="50" cy="40" r="2.5" style={{ fill: "var(--mm-paper-edge)" }} />
      {[40, 52, 62].map((x, i) => (
        <path key={x} d={`M${x} 30 q-4 -6 0 -11 q4 -5 0 -11`} fill="none" style={{ stroke: "var(--mm-sky)" }} strokeWidth="1.6" strokeLinecap="round" opacity={0.5 - i * 0.08} />
      ))}
    </g>
  );
}

function Koi() {
  return (
    <g>
      <ellipse cx="50" cy="54" rx="40" ry="34" fill="url(#mm-sky)" opacity="0.35" />
      <circle cx="50" cy="54" r="26" fill="none" style={{ stroke: "var(--mm-sky)" }} strokeWidth="1" opacity="0.6" />
      <circle cx="50" cy="54" r="34" fill="none" style={{ stroke: "var(--mm-sky)" }} strokeWidth="0.8" opacity="0.4" />
      <path d="M22 60 C30 40 56 34 72 44 C78 48 80 54 76 58 C66 66 40 70 22 60 Z" fill="url(#mm-orange)" />
      <path d="M24 60 L8 48 Q12 60 6 74 Z" fill="url(#mm-orange)" opacity="0.9" />
      <path d="M44 44 C50 40 58 42 62 48 C56 52 48 50 44 44 Z" style={{ fill: "var(--mm-cream)" }} />
      <path d="M34 62 C40 58 46 60 48 64 C42 66 36 66 34 62 Z" style={{ fill: "var(--mm-cream)" }} />
      <path d="M48 62 Q52 74 44 80 Q46 70 42 64 Z" fill="url(#mm-orange)" opacity="0.85" />
      <path d="M52 44 Q56 32 66 30 Q60 38 60 44 Z" fill="url(#mm-orange)" opacity="0.85" />
      <circle cx="70" cy="48" r="2.4" style={ink} />
      <circle cx="70.6" cy="47.4" r="0.8" style={{ fill: "var(--mm-cream)" }} />
      <path d="M76 56 q6 2 8 7" fill="none" style={{ stroke: "var(--mm-orange)" }} strokeWidth="1" />
    </g>
  );
}

function Lotus() {
  const petal = (a: number, len: number, w: number) => (
    <path key={`${a}-${len}`} transform={`rotate(${a} 50 62)`} d={`M50 62 C${50 - w} ${62 - len * 0.5} ${50 - w * 0.5} ${62 - len} 50 ${62 - len - 4} C${50 + w * 0.5} ${62 - len} ${50 + w} ${62 - len * 0.5} 50 62 Z`} fill="url(#mm-pink)" />
  );
  return (
    <g>
      <ellipse cx="50" cy="74" rx="40" ry="12" fill="url(#mm-jade)" />
      <path d="M50 74 L86 70" style={{ stroke: "var(--mm-jade-light)" }} strokeWidth="1" />
      {[-62, 62].map((a) => petal(a, 30, 11))}
      {[-34, 34].map((a) => petal(a, 36, 12))}
      {petal(0, 42, 13)}
      {[-16, 16].map((a) => petal(a, 34, 10))}
      <ellipse cx="50" cy="56" rx="7" ry="3.5" fill="url(#mm-gold)" />
    </g>
  );
}

function Blossom() {
  const flower = (x: number, y: number, r: number) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy={-r * 0.62} rx={r * 0.5} ry={r * 0.62} transform={`rotate(${a})`} fill="url(#mm-pink)" />
      ))}
      <circle r={r * 0.28} fill="url(#mm-gold)" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <circle key={a} cx={Math.cos((a * Math.PI) / 180) * r * 0.42} cy={Math.sin((a * Math.PI) / 180) * r * 0.42} r="0.9" style={{ fill: "var(--mm-red-dark)" }} />
      ))}
    </g>
  );
  return (
    <g>
      <path d="M10 88 C30 70 40 62 52 48 C60 38 70 30 90 22" fill="none" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="5" strokeLinecap="round" />
      <path d="M48 52 C52 62 56 68 64 74" fill="none" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="3" strokeLinecap="round" />
      <path d="M70 31 C70 22 66 16 60 12" fill="none" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="2.4" strokeLinecap="round" />
      {flower(36, 63, 13)}
      {flower(66, 72, 10)}
      {flower(60, 16, 9)}
      {flower(80, 30, 8)}
      <circle cx="22" cy="78" r="3" style={{ fill: "var(--mm-pink)" }} />
    </g>
  );
}

function Teapot() {
  return (
    <g>
      {shadow(48, 86, 32)}
      <path d="M74 52 C86 46 90 34 86 28" fill="none" style={{ stroke: "var(--mm-jade)" }} strokeWidth="5" strokeLinecap="round" />
      <path d="M22 50 C10 52 8 66 18 70" fill="none" style={{ stroke: "var(--mm-jade)" }} strokeWidth="5" strokeLinecap="round" />
      <path d="M20 58 C20 40 32 34 48 34 C64 34 76 40 76 58 C76 74 66 84 48 84 C30 84 20 74 20 58 Z" fill="url(#mm-jade)" />
      <path d="M26 58 C30 66 40 70 48 70" fill="none" style={{ stroke: "var(--mm-gold-light)" }} strokeWidth="1.4" opacity="0.8" />
      <ellipse cx="36" cy="48" rx="6" ry="9" style={{ fill: "var(--mm-cream)" }} opacity="0.25" />
      <ellipse cx="48" cy="34" rx="16" ry="4" fill="url(#mm-gold)" />
      <circle cx="48" cy="28" r="4" fill="url(#mm-gold)" />
      <path d="M58 22 q-4 -6 0 -10 q4 -4 0 -9" fill="none" style={{ stroke: "var(--mm-sky)" }} strokeWidth="1.5" opacity="0.5" />
    </g>
  );
}

function Fan() {
  const ribs = Array.from({ length: 9 }, (_, i) => -44 + i * 11);
  return (
    <g>
      <path d="M50 84 L12 46 A54 54 0 0 1 88 46 Z" fill="url(#mm-red)" />
      <path d="M50 84 L12 46 A54 54 0 0 1 88 46 Z" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1.8" />
      <path d="M24 58 A36 36 0 0 1 76 58" fill="none" style={{ stroke: "var(--mm-gold-light)" }} strokeWidth="1" opacity="0.7" />
      {ribs.map((a) => (
        <line key={a} x1="50" y1="84" x2={50 + Math.sin((a * Math.PI) / 180) * 50} y2={84 - Math.cos((a * Math.PI) / 180) * 50} style={{ stroke: "var(--mm-red-dark)" }} strokeWidth="0.8" opacity="0.7" />
      ))}
      <path d="M36 44 C42 36 54 34 62 40 C56 42 46 44 36 44 Z" style={{ fill: "var(--mm-cream)" }} opacity="0.7" />
      <circle cx="50" cy="84" r="4" fill="url(#mm-gold)" />
      <path d="M50 88 q2 6 -2 10" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1.4" />
    </g>
  );
}

function Moon() {
  return (
    <g>
      <circle cx="54" cy="44" r="34" fill="url(#mm-glow)" />
      <path d="M62 16 A30 30 0 1 0 74 64 A24 24 0 1 1 62 16 Z" fill="url(#mm-gold)" />
      <path d="M14 76 C14 68 24 64 30 68 C32 60 44 58 48 66 C52 62 62 64 62 72 C68 72 72 78 66 82 L18 82 C12 82 10 78 14 76 Z" fill="url(#mm-sky)" opacity="0.9" />
      <path d="M26 74 q6 -4 10 0 M44 72 q4 -3 8 0" fill="none" style={{ stroke: "var(--mm-cream)" }} strokeWidth="1.2" opacity="0.7" />
      {[[80, 22], [86, 40], [24, 26]].map(([x, y]) => (
        <path key={`${x}-${y}`} transform={`translate(${x} ${y})`} d="M0 -4 L1 -1 L4 0 L1 1 L0 4 L-1 1 L-4 0 L-1 -1 Z" fill="url(#mm-gold)" />
      ))}
    </g>
  );
}

function Mountain() {
  return (
    <g>
      <circle cx="66" cy="32" r="13" fill="url(#mm-sun)" />
      <path d="M4 84 L34 32 Q38 26 42 32 L62 62 L72 50 Q75 46 78 50 L96 84 Z" fill="url(#mm-jade)" />
      <path d="M34 32 Q38 26 42 32 L46 40 L40 38 L36 42 L31 37 Z" style={{ fill: "var(--mm-cream)" }} />
      <path d="M4 84 L22 58 L40 84 Z" style={{ fill: "var(--mm-jade)" }} opacity="0.85" />
      <path d="M6 70 C24 66 40 72 58 68 C72 65 84 70 96 68" fill="none" style={{ stroke: "var(--mm-cream)" }} strokeWidth="2.4" opacity="0.6" strokeLinecap="round" />
      <path d="M14 78 C34 74 52 80 70 76" fill="none" style={{ stroke: "var(--mm-cream)" }} strokeWidth="1.6" opacity="0.5" strokeLinecap="round" />
    </g>
  );
}

function RedPanda() {
  return (
    <g>
      {shadow(50, 88, 30)}
      <path d="M22 34 L18 14 L38 24 Z" fill="url(#mm-orange)" />
      <path d="M78 34 L82 14 L62 24 Z" fill="url(#mm-orange)" />
      <path d="M24 30 L22 19 L33 25 Z" style={{ fill: "var(--mm-cream)" }} />
      <path d="M76 30 L78 19 L67 25 Z" style={{ fill: "var(--mm-cream)" }} />
      <ellipse cx="50" cy="54" rx="32" ry="28" fill="url(#mm-orange)" />
      <path d="M26 58 C30 72 42 80 50 80 C58 80 70 72 74 58 C66 64 58 62 50 66 C42 62 34 64 26 58 Z" style={{ fill: "var(--mm-cream)" }} />
      <ellipse cx="37" cy="40" rx="6" ry="3.4" style={{ fill: "var(--mm-cream)" }} />
      <ellipse cx="63" cy="40" rx="6" ry="3.4" style={{ fill: "var(--mm-cream)" }} />
      <path d="M30 50 Q38 58 34 68" fill="none" style={{ stroke: "var(--mm-red-dark)" }} strokeWidth="4" strokeLinecap="round" opacity="0.8" />
      <path d="M70 50 Q62 58 66 68" fill="none" style={{ stroke: "var(--mm-red-dark)" }} strokeWidth="4" strokeLinecap="round" opacity="0.8" />
      <circle cx="39" cy="50" r="3.6" style={ink} />
      <circle cx="61" cy="50" r="3.6" style={ink} />
      <circle cx="40" cy="49" r="1.1" style={{ fill: "var(--mm-cream)" }} />
      <circle cx="62" cy="49" r="1.1" style={{ fill: "var(--mm-cream)" }} />
      <ellipse cx="50" cy="63" rx="4.5" ry="3.2" fill="url(#mm-ink)" />
      <path d="M46 69 Q50 72 54 69" fill="none" style={{ stroke: "var(--mm-ink)" }} strokeWidth="1.2" strokeLinecap="round" />
    </g>
  );
}

function Crane() {
  return (
    <g>
      <circle cx="70" cy="26" r="10" fill="url(#mm-sun)" opacity="0.85" />
      <line x1="46" y1="70" x2="44" y2="94" style={{ stroke: "var(--mm-ink)" }} strokeWidth="1.4" />
      <path d="M52 70 L56 82 L50 82" fill="none" style={{ stroke: "var(--mm-ink)" }} strokeWidth="1.4" />
      <path d="M24 56 C30 44 48 42 62 48 C70 52 72 60 66 66 C56 74 34 72 24 56 Z" fill="url(#mm-fur)" />
      <path d="M22 56 C14 54 8 60 6 66 C14 64 20 66 26 62 Z" fill="url(#mm-ink)" />
      <path d="M30 52 C36 40 52 36 58 42" fill="none" style={{ stroke: "var(--mm-paper-edge)" }} strokeWidth="1.2" />
      <path d="M62 50 C66 38 62 28 66 20" fill="none" style={{ stroke: "var(--mm-ink)" }} strokeWidth="4" strokeLinecap="round" />
      <path d="M62 50 C66 38 62 28 66 20" fill="none" style={{ stroke: "var(--mm-fur)" }} strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="68" cy="18" rx="4.4" ry="3.6" fill="url(#mm-fur)" />
      <circle cx="68" cy="15.5" r="2" style={{ fill: "var(--mm-red)" }} />
      <path d="M72 18 L84 21 L72 20 Z" fill="url(#mm-gold)" />
      <circle cx="69" cy="18" r="0.8" style={ink} />
    </g>
  );
}

function Peach() {
  return (
    <g>
      {shadow(50, 88, 28)}
      <path d="M50 24 C40 14 28 14 22 20 C32 22 40 26 48 30 Z" fill="url(#mm-leaf)" />
      <path d="M52 26 C62 12 76 12 82 18 C72 22 62 26 54 30 Z" fill="url(#mm-leaf)" />
      <path d="M50 30 C26 26 16 46 22 64 C28 80 44 86 50 86 C56 86 72 80 78 64 C84 46 74 26 50 30 Z" fill="url(#mm-peach)" />
      <path d="M50 32 C44 46 44 66 50 84" fill="none" style={{ stroke: "var(--mm-pink-dark)" }} strokeWidth="1.4" opacity="0.6" />
      <ellipse cx="36" cy="48" rx="6" ry="10" style={{ fill: "var(--mm-cream)" }} opacity="0.35" />
      <line x1="50" y1="30" x2="51" y2="22" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

function Kite() {
  return (
    <g>
      <path d="M54 64 C46 72 58 78 50 86 C44 92 52 96 48 99" fill="none" style={{ stroke: "var(--mm-ink)" }} strokeWidth="0.9" />
      {[[50, 74], [52, 84], [48, 93]].map(([x, y]) => (
        <path key={y} d={`M${x - 5} ${y - 3} L${x} ${y} L${x - 5} ${y + 3} Z M${x + 5} ${y - 3} L${x} ${y} L${x + 5} ${y + 3} Z`} fill="url(#mm-red)" />
      ))}
      <path d="M50 6 L80 36 L50 66 L20 36 Z" fill="url(#mm-red)" />
      <path d="M50 6 L80 36 L50 36 Z" style={{ fill: "var(--mm-gold-light)" }} opacity="0.45" />
      <path d="M50 36 L20 36 L50 66 Z" style={{ fill: "var(--mm-gold)" }} opacity="0.35" />
      <line x1="50" y1="6" x2="50" y2="66" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="1.4" />
      <line x1="20" y1="36" x2="80" y2="36" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="1.4" />
      <path d="M50 6 L80 36 L50 66 L20 36 Z" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1.2" />
      <circle cx="50" cy="36" r="6" fill="url(#mm-gold)" />
    </g>
  );
}

function Drum() {
  return (
    <g>
      {shadow(50, 88, 32)}
      <line x1="20" y1="10" x2="54" y2="34" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="3" strokeLinecap="round" />
      <line x1="80" y1="10" x2="46" y2="34" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="3" strokeLinecap="round" />
      <circle cx="20" cy="10" r="3.4" fill="url(#mm-red)" />
      <circle cx="80" cy="10" r="3.4" fill="url(#mm-red)" />
      <path d="M18 40 L18 76 C18 84 82 84 82 76 L82 40 Z" fill="url(#mm-red)" />
      <path d="M18 46 C18 54 82 54 82 46" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1.6" />
      <path d="M18 72 C18 80 82 80 82 72" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1.6" />
      {[24, 34, 44, 56, 66, 76].map((x) => (
        <circle key={x} cx={x} cy={x < 30 || x > 70 ? 50 : 52.5} r="1.4" fill="url(#mm-gold)" />
      ))}
      <ellipse cx="50" cy="40" rx="32" ry="9" style={{ fill: "var(--mm-cream)" }} />
      <ellipse cx="50" cy="40" rx="32" ry="9" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1.4" />
      <circle cx="50" cy="40" r="5" fill="none" style={{ stroke: "var(--mm-red)" }} strokeWidth="1.2" opacity="0.6" />
    </g>
  );
}

function Umbrella() {
  return (
    <g>
      <path d="M50 30 L50 86 Q50 94 44 92" fill="none" style={{ stroke: "var(--mm-wood-dark)" }} strokeWidth="3" strokeLinecap="round" />
      <path d="M8 52 C10 26 30 12 50 12 C70 12 90 26 92 52 C86 46 78 46 71 52 C64 46 57 46 50 52 C43 46 36 46 29 52 C22 46 14 46 8 52 Z" fill="url(#mm-red)" />
      {[[29, 52], [50, 52], [71, 52]].map(([x]) => (
        <path key={x} d={`M50 12 Q${x + (x - 50) * 0.1} 30 ${x} 52`} fill="none" style={{ stroke: "var(--mm-red-dark)" }} strokeWidth="1" opacity="0.7" />
      ))}
      <path d="M50 12 Q20 22 8 52 M50 12 Q80 22 92 52" fill="none" style={{ stroke: "var(--mm-red-dark)" }} strokeWidth="1" opacity="0.5" />
      <path d="M20 40 C28 34 36 30 44 28" fill="none" style={{ stroke: "var(--mm-gold-light)" }} strokeWidth="1.6" opacity="0.7" />
      <circle cx="50" cy="11" r="2.4" fill="url(#mm-gold)" />
    </g>
  );
}

function Ginkgo() {
  const veins = Array.from({ length: 11 }, (_, i) => -50 + i * 10);
  return (
    <g>
      <path d="M50 88 C50 74 49 66 50 58" fill="none" style={{ stroke: "var(--mm-wood)" }} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M50 60 C36 56 14 42 12 24 C30 14 46 18 48 30 C49 22 50 18 50 18 C50 18 51 22 52 30 C54 18 70 14 88 24 C86 42 64 56 50 60 Z" fill="url(#mm-gold)" />
      {veins.map((a) => (
        <line key={a} x1="50" y1="58" x2={50 + Math.sin((a * Math.PI) / 180) * 40} y2={58 - Math.cos((a * Math.PI) / 180) * 34} style={{ stroke: "var(--mm-gold-dark)" }} strokeWidth="0.6" opacity="0.6" />
      ))}
      <path d="M50 60 C36 56 14 42 12 24" fill="none" style={{ stroke: "var(--mm-gold-dark)" }} strokeWidth="0.9" opacity="0.5" />
    </g>
  );
}

export const FACES: { name: string; Art: () => React.JSX.Element }[] = [
  { name: "Panda", Art: Panda },
  { name: "Bamboo", Art: Bamboo },
  { name: "Lantern", Art: Lantern },
  { name: "Steamed bun", Art: Bao },
  { name: "Koi fish", Art: Koi },
  { name: "Lotus", Art: Lotus },
  { name: "Plum blossom", Art: Blossom },
  { name: "Teapot", Art: Teapot },
  { name: "Fan", Art: Fan },
  { name: "Moon", Art: Moon },
  { name: "Mountain", Art: Mountain },
  { name: "Red panda", Art: RedPanda },
  { name: "Crane", Art: Crane },
  { name: "Peach", Art: Peach },
  { name: "Kite", Art: Kite },
  { name: "Drum", Art: Drum },
  { name: "Umbrella", Art: Umbrella },
  { name: "Ginkgo leaf", Art: Ginkgo },
];

/** The card back: deep jade, a gold lattice, a double gold frame and a panda medallion. */
export function CardBack() {
  return (
    <svg viewBox="0 0 75 100" className="size-full" aria-hidden="true">
      <rect width="75" height="100" fill="url(#mm-lattice)" />
      <rect x="4.5" y="4.5" width="66" height="91" rx="4" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1" />
      <rect x="7" y="7" width="61" height="86" rx="3" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="0.5" opacity="0.7" />
      <circle cx="37.5" cy="50" r="15" style={{ fill: "var(--mm-back-dark)" }} />
      <circle cx="37.5" cy="50" r="15" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="1" />
      <circle cx="37.5" cy="50" r="12.5" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="0.4" opacity="0.7" />
      <g transform="translate(37.5 51) scale(0.2)">
        <circle cx="-21" cy="-24" r="10" fill="url(#mm-gold)" />
        <circle cx="21" cy="-24" r="10" fill="url(#mm-gold)" />
        <ellipse cx="0" cy="0" rx="30" ry="27" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="4.5" />
        <ellipse cx="-12" cy="-3" rx="7" ry="10" transform="rotate(30 -12 -3)" fill="url(#mm-gold)" />
        <ellipse cx="12" cy="-3" rx="7" ry="10" transform="rotate(-30 12 -3)" fill="url(#mm-gold)" />
        <ellipse cx="0" cy="11" rx="5" ry="3.5" fill="url(#mm-gold)" />
      </g>
      {[[11, 11, 0], [64, 11, 90], [64, 89, 180], [11, 89, 270]].map(([x, y, a]) => (
        <path key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${a})`} d="M0 6 Q0 0 6 0 M2 8 Q2 2 8 2" fill="none" style={{ stroke: "var(--mm-gold)" }} strokeWidth="0.8" />
      ))}
    </svg>
  );
}
