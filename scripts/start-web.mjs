import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backend = resolve(root, "packages/backend");
const web = resolve(root, "apps/web");
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const localSecretPath = resolve(backend, ".convex/dev-secret");

process.loadEnvFile(resolve(root, ".env.local"));
process.loadEnvFile(resolve(web, ".env.local"));
process.loadEnvFile(resolve(backend, ".env.local"));

const required = (name) => {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} was not provided`);
  }
  return value;
};

const portlessUrl = required("PORTLESS_URL");
const credentialPoolSecret = process.env.CODEX_CREDENTIAL_POOL_SECRET;

let betterAuthSecret = existsSync(localSecretPath)
  ? readFileSync(localSecretPath, "utf8").trim()
  : "";
if (!/^[0-9a-f]{64}$/.test(betterAuthSecret)) {
  mkdirSync(dirname(localSecretPath), { recursive: true });
  betterAuthSecret = randomBytes(32).toString("hex");
  writeFileSync(localSecretPath, betterAuthSecret, {
    mode: 0o600,
  });
}

for (const [name, value] of [
  ["BETTER_AUTH_SECRET", betterAuthSecret],
  ["SITE_URL", portlessUrl],
  ...(credentialPoolSecret
    ? [["CODEX_CREDENTIAL_POOL_SECRET", credentialPoolSecret]]
    : []),
]) {
  const result = spawnSync(pnpm, ["exec", "convex", "env", "set", name], {
    cwd: backend,
    input: value,
    stdio: ["pipe", "inherit", "inherit"],
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (process.argv.includes("--configure-only")) {
  process.exit(0);
}

const convexUrl = required("CONVEX_URL");
const convexSiteUrl = required("CONVEX_SITE_URL");

const seed = spawnSync(pnpm, ["exec", "convex", "run", "seed:development"], {
  cwd: backend,
  stdio: "inherit",
});
if (seed.status !== 0) {
  process.exit(seed.status ?? 1);
}

const next = spawnSync(pnpm, ["dev"], {
  cwd: web,
  env: {
    ...process.env,
    CONVEX_URL: convexUrl,
    NEXT_PUBLIC_CONVEX_SITE_URL: convexSiteUrl,
    NEXT_PUBLIC_CONVEX_URL: convexUrl,
    SITE_URL: portlessUrl,
    TRIAGE_APP_URL: portlessUrl,
  },
  stdio: "inherit",
});

process.exitCode = next.status ?? 1;
