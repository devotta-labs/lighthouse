import { randomBytes } from "node:crypto";

import { createSeedAuth } from "../src/auth";
import { getDb } from "../src/db/client";
import { promoteToAdmin } from "../src/trpc/routers/users";

const PASSWORD_BYTES = 24;

const [rawEmail, name] = process.argv.slice(2);

if (!(rawEmail && name)) {
  throw new Error("Usage: tsx scripts/bootstrap-admin.ts <email> <name>");
}

const email = rawEmail.trim().toLowerCase();

const password = randomBytes(PASSWORD_BYTES).toString("hex");

const db = getDb();

const response = await createSeedAuth(db).api.signUpEmail({
  asResponse: true,
  body: { email, name, password },
});

if (!response.ok) {
  throw new Error(
    `Could not create the admin user: ${response.status} ${await response.text()}`
  );
}

await promoteToAdmin(db, email);

process.stdout.write(`${JSON.stringify({ email, password })}\n`);

process.exit(0);
