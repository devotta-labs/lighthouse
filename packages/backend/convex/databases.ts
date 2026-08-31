import { v } from "convex/values";

import { DHIS2_VERSIONS } from "../src/constants";

import { components } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import { requireAuthenticatedUser, requireRole } from "./authHelpers";

const DATABASE_VERSIONS = new Set<string>(
  DHIS2_VERSIONS.map((version) => version.key)
);

const versionLine = (version: string): string =>
  version.split(".").slice(0, 2).join(".");

interface AuthUser {
  _id: string;
  name: string;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx);
    const [databases, usersResult] = await Promise.all([
      ctx.db.query("databases").order("asc").collect(),
      ctx.runQuery(components.betterAuth.adapter.findMany, {
        model: "user",
        paginationOpts: { cursor: null, numItems: 200 },
      }),
    ]);
    const users = new Map(
      (usersResult.page as AuthUser[]).map((user) => [user._id, user.name])
    );
    return databases.map((database) => ({
      ...database,
      addedByName: users.get(database.addedByUserId) ?? "Unknown member",
      baseVersion: versionLine(database.baseVersion),
    }));
  },
});

export const add = mutation({
  args: {
    baseVersion: v.string(),
    dumpUrl: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");
    const name = args.name.trim();
    const dumpUrl = args.dumpUrl.trim();
    const baseVersion = args.baseVersion.trim();
    if (!name) {
      throw new Error("Database name is required");
    }
    if (!DATABASE_VERSIONS.has(baseVersion)) {
      throw new Error("Unsupported DHIS2 version");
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
      addedByUserId: user._id,
      baseVersion,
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
    if ((await ctx.db.query("databases").take(1)).length > 0) {
      return;
    }
    await ctx.db.insert("databases", {
      addedByUserId: user._id,
      baseVersion: "2.41",
      dumpUrl:
        "https://databases.dhis2.org/sierra-leone/2.41/dhis2-db-sierra-leone.sql.gz",
      name: "Sierra Leone demo",
    });
    await ctx.db.insert("databases", {
      addedByUserId: user._id,
      baseVersion: "2.42",
      dumpUrl: "https://databases.dhis2.org/climate/laos/2.42/laos.sql.gz",
      name: "Laos climate",
    });
  },
});
