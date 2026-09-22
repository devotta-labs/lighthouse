import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import { databases } from "../../db/schema";
import { authUserNames } from "../../server/auth-helpers";
import {
  adminMutationProcedure,
  authedMutationProcedure,
  authedProcedure,
  router,
} from "../init";

const DATABASE_LIST_LIMIT = 200;

const DEFAULT_DATABASES = [
  {
    dumpUrl:
      "https://databases.dhis2.org/sierra-leone/2.41/dhis2-db-sierra-leone.sql.gz",
    name: "Sierra Leone demo",
  },
  {
    dumpUrl: "https://databases.dhis2.org/climate/laos/2.42/laos.sql.gz",
    name: "Laos climate",
  },
] as const;

export const databasesRouter = router({
  add: adminMutationProcedure
    .input(z.object({ dumpUrl: z.string(), name: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const name = input.name.trim();
      const dumpUrl = input.dumpUrl.trim();

      if (!name) {
        throw new Error("Database name is required");
      }

      let url: URL;

      try {
        url = new URL(dumpUrl);
      } catch (error) {
        throw new Error("Dump URL is invalid", { cause: error });
      }

      if (url.protocol !== "https:") {
        throw new Error("Dump URL must use HTTPS");
      }

      const [database] = await ctx.db
        .insert(databases)
        .values({
          addedByName: ctx.user.name,
          addedByUserId: ctx.user.id,
          dumpUrl: url.toString(),
          name,
        })
        .returning({ id: databases.id });

      if (!database) {
        throw new Error("Could not add database");
      }

      return database.id;
    }),

  list: authedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select()
      .from(databases)
      .orderBy(asc(databases.createdAt), asc(databases.id))
      .limit(DATABASE_LIST_LIMIT);

    const users = await authUserNames(
      ctx.db,
      rows.flatMap((database) =>
        database.addedByName ? [] : [database.addedByUserId]
      )
    );

    return rows.map((database) => ({
      addedByName:
        database.addedByName ??
        users.get(database.addedByUserId) ??
        "Unknown member",
      addedByUserId: database.addedByUserId,
      createdAt: database.createdAt,
      dumpUrl: database.dumpUrl,
      id: database.id,
      name: database.name,
    }));
  }),

  remove: adminMutationProcedure
    .input(z.object({ databaseId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.delete(databases).where(eq(databases.id, input.databaseId));

      return null;
    }),

  seedDefaults: authedMutationProcedure.mutation(async ({ ctx }) => {
    if ((ctx.user.role ?? "user") !== "admin") {
      throw new Error("Forbidden");
    }

    const existing = await ctx.db
      .select({ id: databases.id })
      .from(databases)
      .limit(1);

    if (existing.length > 0) {
      return null;
    }

    await ctx.db.insert(databases).values(
      DEFAULT_DATABASES.map((database) => ({
        ...database,
        addedByName: ctx.user.name,
        addedByUserId: ctx.user.id,
      }))
    );

    return null;
  }),
});
