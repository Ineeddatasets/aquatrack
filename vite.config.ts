// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

/**
 * The port the AquaTrack API listens on, so the dev proxy always points at it:
 * API_PORT if given, else PORT from backend/.env (the API's own setting), else 4000.
 * One source of truth, so the web app can never quietly talk to some other app.
 */
function apiPort(): string {
  if (process.env["API_PORT"]) return process.env["API_PORT"];
  const file = new URL("./backend/.env", import.meta.url);
  if (existsSync(file)) {
    const port = parseEnv(readFileSync(file, "utf8"))["PORT"];
    if (port) return port;
  }
  return "4000";
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    server: {
      // Dev only: forward /api to the backend started by `npm run dev:api` (backend/).
      // If it isn't running the proxy fails, and src/services/api.ts falls back to the
      // in-memory mock. Keep the port in sync with the backend's PORT (default 4000).
      proxy: {
        // ws: the instant-updates socket at /api/realtime goes through the same proxy.
        // Follows the API's port (see apiPort above), e.g. PORT=4100 in backend/.env.
        "/api": {
          target: `http://localhost:${apiPort()}`,
          changeOrigin: true,
          ws: true,
        },
      },
    },
  },
});
