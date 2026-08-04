import { readFile } from "node:fs/promises";
import process from "node:process";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

const [name, path] = process.argv.slice(2);
if (!(name && path)) {
  throw new Error("Usage: pnpm codex:credential <name> <path-to-auth.json>");
}

const url = process.env.CONVEX_URL;
const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;
if (!(url && secret)) {
  throw new Error(
    "CONVEX_URL and CODEX_CREDENTIAL_POOL_SECRET must be configured"
  );
}

const client = new ConvexHttpClient(url);
await client.mutation(api.codexCredentials.put, {
  authJson: await readFile(path, "utf8"),
  name,
  secret,
});

process.stdout.write(`Stored Codex credential ${name}\n`);
