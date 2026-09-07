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

export async function authUserNames(
  ctx: QueryCtx,
  rawUserIds: readonly string[]
): Promise<Map<string, string>> {
  const userIds = Array.from(new Set(rawUserIds));
  if (userIds.length === 0) {
    return new Map();
  }
  const pages = await Promise.all(
    batches(userIds, AUTH_USER_LOOKUP_BATCH_SIZE).map(async (batch) =>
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
}

export async function requireAuthenticatedUser(ctx: AuthContext) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Not authenticated");
  }
  return identity;
}

/**
 * Better Auth user ID of the caller, or undefined for service callers such as
 * Harbor API keys that are not tied to an interactive account.
 */
export async function currentAuthUserId(
  ctx: GenericCtx<DataModel>
): Promise<string | undefined> {
  // Better Auth's JWT subject is its user ID. Service capabilities have no
  // user identity; permission checks remain in each public function.
  return (await ctx.auth.getUserIdentity())?.subject;
}

export async function requireRole(ctx: GenericCtx<DataModel>, role: "admin") {
  const user = await authComponent.getAuthUser(ctx);
  if ((user.role ?? "user") !== role) {
    throw new Error("Forbidden");
  }
  return user;
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export async function requireRunCapability(
  ctx: RunAuthContext,
  runId: Id<"triageRuns">,
  workflowToken: string
) {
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
}

export async function requireWorkbenchTurnCapability(
  ctx: RunAuthContext,
  turnId: Id<"workbenchTurns">,
  workflowToken: string
) {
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
}
