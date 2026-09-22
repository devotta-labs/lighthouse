import type { GenericCtx } from "@convex-dev/better-auth";

import { authUserSchema } from "../src/auth-user";
import { components } from "./_generated/api";
import type { DataModel, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";

type AuthContext = Pick<QueryCtx, "auth">;

type RunAuthContext = Pick<QueryCtx, "db">;

const AUTH_USER_LOOKUP_BATCH_SIZE = 100;

const userNamesSchema = authUserSchema.pick({ _id: true, name: true }).array();

const batches = <T>(values: readonly T[], size: number): T[][] => {
  const result: T[][] = [];

  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }

  return result;
};

export const authUserNames = async (
  ctx: QueryCtx,
  rawUserIds: readonly string[]
): Promise<Map<string, string>> => {
  const userIds = [...new Set(rawUserIds)];

  if (userIds.length === 0) {
    return new Map();
  }

  const pages = await Promise.all(
    batches(userIds, AUTH_USER_LOOKUP_BATCH_SIZE).map((batch) =>
      ctx.runQuery(components.betterAuth.adapter.findMany, {
        model: "user",
        paginationOpts: { cursor: null, numItems: batch.length },
        select: ["_id", "name"],
        where: [{ field: "_id", operator: "in", value: batch }],
      })
    )
  );

  const users = pages.flatMap((page) => userNamesSchema.parse(page.page));

  return new Map(users.map((user) => [user._id, user.name]));
};

export const requireAuthenticatedUser = async (ctx: AuthContext) => {
  const identity = await ctx.auth.getUserIdentity();

  if (!identity) {
    throw new Error("Not authenticated");
  }

  return identity;
};

/**
 * Better Auth user ID of the caller, or undefined for service callers such as
 * Harbor API keys that are not tied to an interactive account.
 */
export const currentAuthUserId = async (
  ctx: GenericCtx<DataModel>
): Promise<string | undefined> => {
  // Better Auth's JWT subject is its user ID. Service capabilities have no
  // user identity; permission checks remain in each public function.
  const identity = await ctx.auth.getUserIdentity();

  return identity?.subject;
};

export const requireRole = async (
  ctx: GenericCtx<DataModel>,
  role: "admin"
) => {
  const user = await authComponent.getAuthUser(ctx);

  if ((user.role ?? "user") !== role) {
    throw new Error("Forbidden");
  }

  return user;
};

const sha256 = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
};

const constantTimeEqual = (left: string, right: string): boolean => {
  if (left.length !== right.length) {
    return false;
  }

  let difference = 0;

  for (let index = 0; index < left.length; index += 1) {
    // eslint-disable-next-line no-bitwise, unicorn/prefer-code-point -- Compare every UTF-16 code unit without content-dependent early exits.
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }

  return difference === 0;
};

export const requireRunCapability = async (
  ctx: RunAuthContext,
  runId: Id<"triageRuns">,
  workflowToken: string
) => {
  const run = await ctx.db.get(runId);

  if (
    !(
      run?.workflowCapabilityHash &&
      constantTimeEqual(await sha256(workflowToken), run.workflowCapabilityHash)
    )
  ) {
    throw new Error("Not authenticated");
  }

  return run;
};

export const requireWorkbenchTurnCapability = async (
  ctx: RunAuthContext,
  turnId: Id<"workbenchTurns">,
  workflowToken: string
) => {
  const turn = await ctx.db.get(turnId);

  if (
    !(
      turn?.workflowCapabilityHash &&
      constantTimeEqual(
        await sha256(workflowToken),
        turn.workflowCapabilityHash
      )
    )
  ) {
    throw new Error("Not authenticated");
  }

  return turn;
};
