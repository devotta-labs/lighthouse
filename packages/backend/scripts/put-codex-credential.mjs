import { readFile } from "node:fs/promises";
import nodePath from "node:path";
import process from "node:process";

import { ConvexHttpClient } from "convex/browser";
import { z } from "zod";

import { api } from "../convex/_generated/api.js";

const { resolve } = nodePath;

const backend = resolve(import.meta.dirname, "..");

process.loadEnvFile(resolve(backend, "../../apps/web/.env.local"));

const [name, path] = process.argv.slice(2);

if (!(name && path)) {
  throw new Error("Usage: pnpm codex:credential <name> <path-to-auth.json>");
}

const url = process.env.NEXT_PUBLIC_CONVEX_URL;

const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;

if (!(url && secret)) {
  throw new Error(
    "NEXT_PUBLIC_CONVEX_URL and CODEX_CREDENTIAL_POOL_SECRET must be configured in apps/web/.env.local"
  );
}

const client = new ConvexHttpClient(url);

const authJson = await readFile(path, "utf-8");

z.looseObject({}).parse(JSON.parse(authJson));

await client.mutation(api.codexCredentials.put, {
  authJson,
  name,
  secret,
});

process.stdout.write(`Stored Codex credential ${name}\n`);
