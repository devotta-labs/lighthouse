import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createConnection } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backend = resolve(root, "packages/backend");
const backendEnvironment = resolve(backend, ".env.local");
const localConfig = resolve(backend, ".convex/local/default/config.json");
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const convexEnvironment = {
  ...process.env,
  CONVEX_AGENT_MODE: "anonymous",
};
let activeChild;

const startConvex = (args, interactive = true) => {
  activeChild = spawn(pnpm, ["exec", "convex", "dev", ...args], {
    cwd: backend,
    detached: process.platform !== "win32",
    env: convexEnvironment,
    stdio: interactive ? "inherit" : ["ignore", "inherit", "inherit"],
  });
  return activeChild;
};

const stopChild = (child, signal) => {
  if (child.exitCode !== null) {
    return;
  }
  if (process.platform === "win32") {
    child.kill(signal);
    return;
  }
  process.kill(-child.pid, signal);
};

const waitForExit = (child) =>
  new Promise((resolveExit) => {
    if (child.exitCode !== null) {
      resolveExit({ code: child.exitCode, signal: child.signalCode });
      return;
    }
    child.once("exit", (code, signal) => resolveExit({ code, signal }));
  });

const canConnect = (port) =>
  new Promise((resolveConnection) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolveConnection(true);
    });
    socket.once("error", () => resolveConnection(false));
    socket.setTimeout(250, () => {
      socket.destroy();
      resolveConnection(false);
    });
  });

const waitForLocalBackend = async (child) => {
  if (child.exitCode !== null) {
    throw new Error("Convex exited before the local deployment was ready");
  }
  if (existsSync(localConfig) && existsSync(backendEnvironment)) {
    const { ports } = JSON.parse(readFileSync(localConfig, "utf8"));
    if (await canConnect(ports.cloud)) {
      return;
    }
  }
  await new Promise((resolveWait) => setTimeout(resolveWait, 250));
  await waitForLocalBackend(child);
};

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (activeChild) {
      stopChild(activeChild, signal);
    }
  });
}

if (!existsSync(localConfig)) {
  rmSync(backendEnvironment, { force: true });
  const bootstrap = startConvex(["--until-success"], false);
  await waitForLocalBackend(bootstrap);
  const configured = spawnSync(
    process.execPath,
    [resolve(root, "scripts/start-web.mjs"), "--configure-only"],
    { env: convexEnvironment, stdio: "inherit" }
  );
  if (configured.status !== 0) {
    stopChild(bootstrap, "SIGTERM");
    process.exit(configured.status ?? 1);
  }
  const result = await waitForExit(bootstrap);
  if (result.code !== 0) {
    process.exit(result.code ?? 1);
  }
}

const development = startConvex([
  "--start",
  "node ../../scripts/start-web.mjs",
]);
const result = await waitForExit(development);
process.exitCode = result.code ?? 1;
