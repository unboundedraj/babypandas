import { Basket, Mat, Panda } from "./art";

/** Catalog picture: a stone-walled garden, a panda pushing a basket toward a lotus mat. */
export function PandaPushThumbnail({ className }: { className?: string }) {
  const at = (x: number, y: number, el: React.ReactNode, key: string) => (
    <svg key={key} x={14 + x * 23} y={10 + y * 23} width="23" height="23" viewBox="0 0 40 40">
      {el}
    </svg>
  );
  return (
    <svg viewBox="0 0 120 104" className={className} aria-hidden="true">
      <rect x="4" y="6" width="112" height="92" rx="14" className="fill-[var(--pp-wall)]" />
      <rect x="14" y="10" width="92" height="69" rx="6" className="fill-[var(--pp-floor)]" />
      {at(3, 0, <Mat />, "m1")}
      {at(3, 2, <Mat />, "m2")}
      {at(3, 2, <Basket home />, "b2")}
      {at(1, 1, <Basket home={false} />, "b1")}
      {at(0, 1, <Panda facing="right" />, "p")}
    </svg>
  );
}
