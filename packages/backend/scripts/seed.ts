import { createSeedAuth } from "../src/auth";
import { DEVELOPMENT_SEED_USER } from "../src/constants";
import { getDb } from "../src/db/client";
import { promoteToAdmin } from "../src/trpc/routers/users";

const USER_ALREADY_EXISTS = 422;

const db = getDb();

const response = await createSeedAuth(db).api.signUpEmail({
  asResponse: true,
  body: DEVELOPMENT_SEED_USER,
});

if (!response.ok && response.status !== USER_ALREADY_EXISTS) {
  throw new Error(
    `Could not seed the development operator user: ${response.status} ${await response.text()}`
  );
}

await promoteToAdmin(db, DEVELOPMENT_SEED_USER.email);

process.stdout.write(`Seeded ${DEVELOPMENT_SEED_USER.email}\n`);

process.exit(0);
