/**
 * Serves the AquaTrack web app from the API's own server, so one service (and one
 * address) runs everything: /api/* is the API, every other path is the web app.
 *
 * It needs the web app's Node build in .output/ (made by `npm run build:web`, which the
 * Dockerfile runs). Without that build, e.g. in local development where Vite serves
 * the pages, only the API runs and other paths answer 404.
 */
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

type NodeHandler = (req: IncomingMessage, res: ServerResponse) => unknown;
export type WebApp = { handle: NodeHandler; dir: string };

const DEFAULT_DIR = fileURLToPath(new URL("../../.output/", import.meta.url));

const TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

/** Loads the built web app, or returns null when there is no build to serve. */
export async function loadWebApp(
  dir = process.env["WEB_DIR"] || DEFAULT_DIR,
): Promise<WebApp | null> {
  const meta = join(dir, "nitro.json");
  if (!existsSync(meta)) return null;
  // A plain `npm run build` targets Cloudflare (Lovable's default), which can't run
  // inside this server. Skip it rather than fail: the API works on its own.
  const { preset, serverEntry = "server/index.mjs" } = JSON.parse(readFileSync(meta, "utf8")) as {
    preset?: string;
    serverEntry?: string;
  };
  if (preset !== "node-middleware") {
    console.warn(
      `[web] ${dir} holds a "${preset ?? "unknown"}" build, not one this server can run; ` +
        "serving the API only. Build the web app with `npm run build:web` to serve it here.",
    );
    return null;
  }
  const entry = join(dir, serverEntry);
  const mod = (await import(pathToFileURL(entry).href)) as { middleware?: NodeHandler };
  if (typeof mod.middleware !== "function") throw new Error(`${entry} has no middleware export.`);
  const pages = mod.middleware;
  const publicDir = resolve(dir, "public");

  return {
    dir,
    handle(req, res) {
      if (serveFile(req, res, publicDir)) return;
      return pages(req, res);
    },
  };
}

/**
 * Sends a file from the build's public folder (scripts, styles, images) if the path
 * names one. Returns false to let the page renderer answer instead.
 */
function serveFile(req: IncomingMessage, res: ServerResponse, publicDir: string): boolean {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
  } catch {
    return false;
  }
  if (pathname === "/" || pathname.includes("\0")) return false;

  // Never outside the public folder, whatever "../" the path contains.
  const file = resolve(publicDir, "." + pathname);
  if (!file.startsWith(publicDir + sep)) return false;
  let size: number;
  try {
    const stat = statSync(file);
    if (!stat.isFile()) return false;
    size = stat.size;
  } catch {
    return false;
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", TYPES[extname(file).toLowerCase()] ?? "application/octet-stream");
  res.setHeader("Content-Length", size);
  res.setHeader("X-Content-Type-Options", "nosniff");
  // Built scripts and styles carry a content hash in their name, so they never change.
  res.setHeader(
    "Cache-Control",
    pathname.startsWith("/assets/")
      ? "public, max-age=31536000, immutable"
      : "public, max-age=3600",
  );
  if (req.method === "HEAD") {
    res.end();
    return true;
  }
  createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
  return true;
}
