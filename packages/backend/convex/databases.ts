import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import {
  authUserNames,
  requireAuthenticatedUser,
  requireRole,
} from "./authHelpers";

const DATABASE_LIST_LIMIT = 200;

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx);

    const databases = await ctx.db
      .query("databases")
      .order("asc")
      .take(DATABASE_LIST_LIMIT);

    const users = await authUserNames(
      ctx,
      databases.flatMap((database) =>
        database.addedByName ? [] : [database.addedByUserId]
      )
    );

    return databases.map((database) => ({
      ...database,
      addedByName:
        database.addedByName ??
        users.get(database.addedByUserId) ??
        "Unknown member",
    }));
  },
});

export const add = mutation({
  args: {
    dumpUrl: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");
    const name = args.name.trim();
    const dumpUrl = args.dumpUrl.trim();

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

    return await ctx.db.insert("databases", {
      addedByName: user.name,
      addedByUserId: user._id,
      dumpUrl: url.toString(),
      name,
    });
  },
});

export const remove = mutation({
  args: { databaseId: v.id("databases") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    await ctx.db.delete(args.databaseId);
  },
});

export const seedDefaults = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.getAuthUser(ctx);

    if ((user.role ?? "user") !== "admin") {
      throw new Error("Forbidden");
    }

    const existing = await ctx.db.query("databases").take(1);

    if (existing.length > 0) {
      return;
    }

    await ctx.db.insert("databases", {
      addedByName: user.name,
      addedByUserId: user._id,
      dumpUrl:
        "https://databases.dhis2.org/sierra-leone/2.41/dhis2-db-sierra-leone.sql.gz",
      name: "Sierra Leone demo",
    });
    await ctx.db.insert("databases", {
      addedByName: user.name,
      addedByUserId: user._id,
      dumpUrl: "https://databases.dhis2.org/climate/laos/2.42/laos.sql.gz",
      name: "Laos climate",
    });
  },
});
