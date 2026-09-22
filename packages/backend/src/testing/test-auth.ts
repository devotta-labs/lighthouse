import { eq } from "drizzle-orm";

import { createSeedAuth, getAuth } from "../auth";
import type { Db } from "../db/client";
import { setDb } from "../db/client";
import { user } from "../db/schema";
import { createContext, createServiceContext } from "../trpc/init";
import { createCaller } from "../trpc/root";
import { createTestDb } from "./test-db";

const PASSWORD = "correct-horse-battery";

export const setupTestDb = async (): Promise<Db> => {
  process.env.SITE_URL ??= "http://localhost:3000";
  process.env.BETTER_AUTH_SECRET ??= "test-secret-with-enough-entropy-000000";
  const db = await createTestDb();
  setDb(db);

  return db;
};

export const createSignedInUser = async (
  db: Db,
  { name = "Test operator", role = "user" } = {}
) => {
  const email = `${crypto.randomUUID()}@example.com`;

  const { user: created } = await createSeedAuth(db).api.signUpEmail({
    body: { email, name, password: PASSWORD },
  });

  await db.update(user).set({ role }).where(eq(user.id, created.id));

  const { headers: responseHeaders } = await getAuth().api.signInEmail({
    body: { email, password: PASSWORD },
    returnHeaders: true,
  });

  const cookie = responseHeaders
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

  const headers = new Headers({ cookie });

  const client = createCaller(async () => await createContext({ db, headers }));

  return { client, user: created };
};

export const serviceClient = (db: Db) => createCaller(createServiceContext(db));
