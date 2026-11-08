// Runs the API and the web app together: `npm run dev:all`. Ctrl+C stops both.
// Both are launched as direct Node processes (no shell), so they exit cleanly on Windows.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const vitePackagePath = require.resolve("vite/package.json");
const vitePackage = JSON.parse(readFileSync(vitePackagePath, "utf8"));
const viteBin = join(
  dirname(vitePackagePath),
  typeof vitePackage.bin === "string" ? vitePackage.bin : vitePackage.bin.vite,
);

const tasks = [
  { name: "api", color: "\x1b[32m", args: ["--watch", "backend/src/index.ts"] },
  { name: "web", color: "\x1b[36m", args: [viteBin, "dev"] },
];

let stopping = false;

const children = tasks.map(({ name, color, args }) => {
  const prefix = `${color}[${name}]\x1b[0m `;
  const child = spawn(process.execPath, args, {
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
  });

  for (const [stream, target] of [
    [child.stdout, process.stdout],
    [child.stderr, process.stderr],
  ]) {
    let pending = "";
    stream.setEncoding("utf8");
    stream.on("data", (chunk) => {
      pending += chunk;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() ?? "";
      for (const line of lines) target.write(`${prefix}${line}\n`);
    });
  }

  child.on("exit", (code) => {
    if (!stopping)
      console.log(
        `${prefix}stopped (exit code ${code ?? 0}) — shutting down the other process too.`,
      );
    stopAll(code ?? 0);
  });
  return child;
});

function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}

process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
