import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import type { Db } from "../db/client";
import * as schema from "../db/schema";

const migrationsFolder = fileURLToPath(
  new URL("../../drizzle", import.meta.url)
);

export const createTestDb = async (): Promise<Db> => {
  const db = drizzle(new PGlite(), { casing: "snake_case", schema });

  await migrate(db, { migrationsFolder });

  return db;
};
