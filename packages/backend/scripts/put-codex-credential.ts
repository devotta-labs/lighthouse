import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import nodePath from "node:path";
import process from "node:process";

import { z } from "zod";

import { getDb, withTransaction } from "../src/db/client";
import { putCodexCredential } from "../src/trpc/routers/codex-credentials";

const { resolve } = nodePath;

const backend = resolve(import.meta.dirname, "..");

const envFile = resolve(backend, "../../apps/web/.env.local");

if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const [name, path] = process.argv.slice(2);

if (!(name && path)) {
  throw new Error("Usage: pnpm codex:credential <name> <path-to-auth.json>");
}

const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;

if (!secret) {
  throw new Error(
    "CODEX_CREDENTIAL_POOL_SECRET must be configured in apps/web/.env.local"
  );
}

const authJson = await readFile(path, "utf-8");

z.looseObject({}).parse(JSON.parse(authJson));

await withTransaction(
  getDb(),
  async (tx) => await putCodexCredential(tx, { authJson, name, secret })
);

process.stdout.write(`Stored Codex credential ${name}\n`);

process.exit(0);
