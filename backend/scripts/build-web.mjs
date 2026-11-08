/**
 * Builds the web app so the API server can serve it (see backend/src/web.ts):
 * the same `vite build`, but targeting Node instead of Lovable's default, Cloudflare.
 * Output goes to .output/. Then `npm run start` runs the API and the web app together.
 */
import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["vite", "build"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, NITRO_PRESET: "node-middleware" },
});
process.exit(result.status ?? 1);
