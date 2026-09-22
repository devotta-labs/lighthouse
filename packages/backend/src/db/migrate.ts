import { fileURLToPath } from "node:url";

import { setupDatabase } from "@workflow/world-postgres/cli";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import { DEFAULT_DATABASE_URL } from "./client";
import * as schema from "./schema";

const migrationsFolder = fileURLToPath(
  new URL("../../drizzle", import.meta.url)
);

const databaseUrl = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;

const client = postgres(databaseUrl, { max: 1 });

await migrate(drizzle(client, { casing: "snake_case", schema }), {
  migrationsFolder,
});

await client.end();

process.env.WORKFLOW_POSTGRES_URL = databaseUrl;

await setupDatabase();
