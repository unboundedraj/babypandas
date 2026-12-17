/**
 * Copies MediaPipe's vision WASM files (Apache-2.0) into public/mediapipe/ so
 * Panda Cam loads them from our own site. Runs after npm install and before
 * every build; the copies are git-ignored.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const from = path.join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const to = path.join(root, "public", "mediapipe");

if (!fs.existsSync(from)) {
  console.warn("copy-mediapipe: @mediapipe/tasks-vision is not installed; skipping.");
  process.exit(0);
}
fs.mkdirSync(to, { recursive: true });
for (const name of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  const src = path.join(from, name);
  const dest = path.join(to, name);
  const same = fs.existsSync(dest) && fs.statSync(dest).size === fs.statSync(src).size;
  if (!same) fs.copyFileSync(src, dest);
}
console.log("copy-mediapipe: WASM files ready in public/mediapipe/");
