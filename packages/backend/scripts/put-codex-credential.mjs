import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

const backend = resolve(dirname(fileURLToPath(import.meta.url)), "..");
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
const authJson = await readFile(path, "utf8");
const parsedAuth = JSON.parse(authJson);
if (
  !(parsedAuth && typeof parsedAuth === "object" && !Array.isArray(parsedAuth))
) {
  throw new Error("Codex auth.json must contain a JSON object");
}

await client.mutation(api.codexCredentials.put, {
  authJson,
  name,
  secret,
});

process.stdout.write(`Stored Codex credential ${name}\n`);
