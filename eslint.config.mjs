import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Installed agent skills (third-party tooling, not app code):
    ".claude/**",
    ".taste-skill/**",
    ".wrangler/**",
    // MediaPipe WASM loader, copied from node_modules (scripts/copy-mediapipe.mjs):
    "public/mediapipe/**",
    "party/.wrangler/**",
  ]),
]);

export default eslintConfig;
