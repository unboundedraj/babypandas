/**
 * Face paint for Panda Cam's 3D filters, painted in the face's own texture
 * space (see `faceUV`), so it wraps round the face mesh: soft panda fur,
 * eye patches, a nose and blush. Browser only (draws on a canvas).
 */
import { LM } from "./face";
import type { CamColors, FilterId } from "./render";

export const TEX = 512;

/** Paint the texture for one face. `uv` holds the face's landmark texture coordinates. */
export function paintFace(ctx: CanvasRenderingContext2D, filter: FilterId, uv: Float32Array, c: CamColors, smile: number) {
  ctx.clearRect(0, 0, TEX, TEX);
  const at = (i: number): [number, number] => [uv[i * 2] * TEX, uv[i * 2 + 1] * TEX];
  const [nx, ny] = at(LM.noseTip);
  const [, ty] = at(LM.top);
  const [, cy] = at(LM.chin);
  const [lx] = at(LM.edgeRight);
  const [rx] = at(LM.edgeLeft);
  const faceW = Math.abs(rx - lx);
  const eyes = [
    mid(at(LM.eyeRightOuter), at(LM.eyeRightInner)),
    mid(at(LM.eyeLeftOuter), at(LM.eyeLeftInner)),
  ].sort((a, b) => a[0] - b[0]);
  const cheeks = [at(LM.cheekRight), at(LM.cheekLeft)].sort((a, b) => a[0] - b[0]);

  if (filter === "panda" || filter === "sleepy") {
    // Soft white fur over the face, fading out towards the edges.
    const fur = ctx.createRadialGradient(nx, (ty + cy) / 2, faceW * 0.1, nx, (ty + cy) / 2, faceW * 0.62);
    fur.addColorStop(0, rgbaOf(c.white, filter === "panda" ? 0.88 : 0.55));
    fur.addColorStop(0.72, rgbaOf(c.white, filter === "panda" ? 0.75 : 0.4));
    fur.addColorStop(1, rgbaOf(c.white, 0));
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(nx, (ty + cy) / 2, faceW * 0.62, Math.abs(cy - ty) * 0.66, 0, 0, Math.PI * 2);
    ctx.fill();
    // Fine fur strokes.
    ctx.strokeStyle = rgbaOf(c.fur, 0.12);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 160; i++) {
      const a = (i * 2.399) % (Math.PI * 2);
      const r = Math.sqrt((i + 1) / 160) * faceW * 0.55;
      const x = nx + Math.cos(a) * r;
      const y = (ty + cy) / 2 + Math.sin(a) * r * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 5, y + Math.sin(a) * 7);
      ctx.stroke();
    }
    // Eye patches, slanting down and out (the eyes themselves are holes in the mesh).
    ctx.save();
    ctx.shadowColor = c.black;
    ctx.shadowBlur = faceW * 0.04;
    ctx.fillStyle = rgbaOf(c.black, 0.92);
    eyes.forEach(([x, y], k) => {
      const side = k === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.ellipse(x + side * faceW * 0.03, y + faceW * 0.04, faceW * 0.16, faceW * 0.12, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  if (filter !== "none") {
    // Blush, glowing with a smile; heart-shaped for Hearts, with leaves for Bamboo.
    ctx.save();
    ctx.globalAlpha = filter === "hearts" ? 0.8 : 0.5 + smile * 0.35;
    for (const [x, y] of cheeks) {
      if (filter === "hearts") heart(ctx, x, y, faceW * 0.12, c.heart);
      else {
        const g = ctx.createRadialGradient(x, y, 0, x, y, faceW * 0.11);
        g.addColorStop(0, c.blush);
        g.addColorStop(1, rgbaOf(c.blush, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, faceW * 0.11, faceW * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (filter === "bamboo") {
        ctx.fillStyle = c.leaf;
        ctx.beginPath();
        ctx.ellipse(x + (x < nx ? -1 : 1) * faceW * 0.08, y - faceW * 0.1, faceW * 0.06, faceW * 0.018, x < nx ? 0.6 : -0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  if (filter === "panda" || filter === "sleepy" || filter === "shades" || filter === "hearts") {
    // A soft rounded panda nose on the tip of the real one, with a shine.
    const w = faceW * 0.085;
    const h = faceW * 0.06;
    ctx.fillStyle = c.black;
    ctx.beginPath();
    ctx.moveTo(nx - w, ny - h * 0.35);
    ctx.bezierCurveTo(nx - w, ny - h * 1.05, nx + w, ny - h * 1.05, nx + w, ny - h * 0.35);
    ctx.bezierCurveTo(nx + w, ny + h * 0.35, nx + w * 0.3, ny + h, nx, ny + h);
    ctx.bezierCurveTo(nx - w * 0.3, ny + h, nx - w, ny + h * 0.35, nx - w, ny - h * 0.35);
    ctx.fill();
    ctx.fillStyle = rgbaOf(c.white, 0.55);
    ctx.beginPath();
    ctx.ellipse(nx - w * 0.35, ny - h * 0.45, w * 0.28, h * 0.18, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  const s = size / 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.4, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9);
  ctx.fill();
}

/** A CSS colour with this opacity ("#rrggbb" or "rgb(…)"). */
function rgbaOf(css: string, alpha: number) {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(css.trim());
  if (short) css = `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  const hex = /^#([0-9a-f]{6})$/i.exec(css.trim());
  if (!hex) return css;
  const v = parseInt(hex[1], 16);
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${alpha})`;
}
