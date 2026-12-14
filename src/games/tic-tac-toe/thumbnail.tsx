export function TicTacToeThumbnail({ className }: { className?: string }) {
  const lines = "stroke-foreground/25";
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" fill="none" strokeLinecap="round" strokeWidth={6}>
      <path className={lines} d="M43 16v88M77 16v88M16 43h88M16 77h88" />
      <path className="stroke-player-1" strokeWidth={8} d="M20 20l14 14M34 20 20 34M54 54l12 12M66 54 54 66M86 86l14 14M100 86l-14 14" />
      <circle className="stroke-player-2" strokeWidth={7} cx="93" cy="27" r="8" />
      <circle className="stroke-player-2" strokeWidth={7} cx="27" cy="93" r="8" />
      <path className="stroke-highlight" strokeWidth={5} strokeOpacity={0.55} d="M18 18l84 84" />
    </svg>
  );
}
