import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

type AuthContext = Pick<QueryCtx, "auth">;
type RunAuthContext = Pick<QueryCtx, "db">;

export async function requireAuthenticatedUser(ctx: AuthContext) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Not authenticated");
  }
  return identity;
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
