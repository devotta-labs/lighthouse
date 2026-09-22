import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";

import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export const DEFAULT_DATABASE_URL =
  "postgres://lighthouse:lighthouse@localhost:5434/lighthouse";

let cachedDb: Db | undefined;

export const createDb = (url: string): Db =>
  drizzle(postgres(url, { max: 10 }), { casing: "snake_case", schema });

export const getDb = (): Db => {
  cachedDb ??= createDb(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL);

  return cachedDb;
};

export const setDb = (db: Db) => {
  cachedDb = db;
};

const SERIALIZATION_FAILURE = "40001";

const DEADLOCK_DETECTED = "40P01";

const MAX_TRANSACTION_ATTEMPTS = 5;

const retryableCodeSchema = z.object({
  code: z.enum([SERIALIZATION_FAILURE, DEADLOCK_DETECTED]),
});

const retryableErrorSchema = z.union([
  retryableCodeSchema,
  z.object({ cause: retryableCodeSchema }),
]);

export const withTransaction = async <T>(
  db: Db,
  fn: (tx: Db) => Promise<T>
): Promise<T> => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.transaction(async (tx) => await fn(tx), {
        isolationLevel: "serializable",
      });
    } catch (error) {
      const retryable = retryableErrorSchema.safeParse(error).success;

      if (attempt >= MAX_TRANSACTION_ATTEMPTS || !retryable) {
        throw error;
      }
    }
  }
};
