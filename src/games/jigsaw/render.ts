/**
 * Browser-only helpers: load a picture, crop it to 4:3, and cut it into piece
 * images. Nothing here leaves the device.
 */
import { BOARD, cellSize, edgesFor, homeOf, piecePath, tabSize, type JigsawState } from "./engine";

/** Pixels per board unit for the cropped picture (1200 × 900). */
const RES = 3;
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

async function decode(source: string | Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof source !== "string") return createImageBitmap(source);
  const img = new Image();
  img.decoding = "async";
  img.src = source;
  await img.decode();
  // SVGs report their intrinsic size; fall back to the board size if they don't.
  if (!img.naturalWidth) {
    img.width = BOARD.w * RES;
    img.height = BOARD.h * RES;
  }
  return Object.assign(img, { width: img.naturalWidth || img.width, height: img.naturalHeight || img.height });
}

/** Load any picture and cover-crop it to the 4:3 board. */
export async function loadPicture(source: string | Blob): Promise<HTMLCanvasElement> {
  const image = await decode(source);
  const canvas = document.createElement("canvas");
  canvas.width = BOARD.w * RES;
  canvas.height = BOARD.h * RES;
  const ctx = canvas.getContext("2d")!;
  const target = canvas.width / canvas.height;
  const ratio = image.width / image.height;
  const sw = ratio > target ? image.height * target : image.width;
  const sh = ratio > target ? image.height : image.width / target;
  ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Check and crop an uploaded file; returns a JPEG data URL of the 4:3 picture. */
export async function prepareUpload(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("That file isn't a picture. Choose a JPG, PNG, WebP or GIF.");
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("That picture is over 15 MB. Choose a smaller one.");
  let canvas: HTMLCanvasElement;
  try {
    canvas = await loadPicture(file);
  } catch {
    throw new Error("This browser can't open that picture (HEIC photos often can't). Try a JPG or PNG.");
  }
  return canvas.toDataURL("image/jpeg", 0.9);
}

const toUrl = (canvas: HTMLCanvasElement) =>
  new Promise<string>((resolve) =>
    canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : canvas.toDataURL()), "image/webp", 0.92),
  );

/** Cut the picture into one transparent image per piece (cell plus tabs). */
export async function cutPieces(picture: HTMLCanvasElement, state: JigsawState): Promise<string[]> {
  const { w, h } = cellSize(state);
  const t = tabSize(state);
  const edges = edgesFor(state.rows, state.cols, state.seed);
  const urls: string[] = [];
  for (let i = 0; i < state.rows * state.cols; i++) {
    const home = homeOf(state, i);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil((w + 2 * t) * RES);
    canvas.height = Math.ceil((h + 2 * t) * RES);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(RES, RES);
    const path = new Path2D(piecePath(edges[i], w, h, t));
    ctx.save();
    ctx.clip(path);
    ctx.drawImage(picture, t - home.x, t - home.y, BOARD.w, BOARD.h);
    // soft bevel: light top-left edge
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.translate(0.6, 0.6);
    ctx.stroke(path);
    ctx.restore();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = "rgba(20,22,30,0.55)";
    ctx.stroke(path);
    urls.push(await toUrl(canvas));
  }
  return urls;
}
