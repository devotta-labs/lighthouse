import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createConnection } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backendEnvironment = resolve(root, "packages/backend/.env.local");
const localState = resolve(root, "packages/backend/.convex/local");
const localConfig = resolve(localState, "default/config.json");
const localDatabase = resolve(
  localState,
  "default/convex_local_backend.sqlite3"
);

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

if (!existsSync(localState)) {
  rmSync(backendEnvironment, { force: true });
  console.info("The local Convex deployment is already clear.");
  process.exit(0);
}

if (existsSync(localConfig)) {
  const { ports } = JSON.parse(readFileSync(localConfig, "utf8"));
  const databaseIsOpen =
    process.platform === "darwin" &&
    existsSync(localDatabase) &&
    spawnSync("lsof", [localDatabase], { stdio: "ignore" }).status === 0;
  if (databaseIsOpen || (await canConnect(ports.cloud))) {
    throw new Error("Stop pnpm dev before clearing the local Convex database");
  }
}

rmSync(localState, { force: true, recursive: true });
rmSync(backendEnvironment, { force: true });
console.info(
  "Cleared the local Convex deployment. Run pnpm dev to recreate it."
);
