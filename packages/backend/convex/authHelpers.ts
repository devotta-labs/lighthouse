import type { QueryCtx } from "./_generated/server"

type AuthContext = Pick<QueryCtx, "auth">

export async function requireAuthenticatedUser(ctx: AuthContext) {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    throw new Error("Not authenticated")
  }
  return identity
}

export async function requireAuthenticatedUserOrWorkflow(
  ctx: AuthContext,
  workflowSecret?: string
) {
  const identity = await ctx.auth.getUserIdentity()
  if (identity) return identity

  const expectedSecret =
    process.env.TRIAGE_WORKFLOW_SECRET ??
    process.env.CODEX_CREDENTIAL_POOL_SECRET
  if (!expectedSecret) {
    throw new Error("TRIAGE_WORKFLOW_SECRET is not configured in Convex")
  }
  if (!workflowSecret || workflowSecret !== expectedSecret) {
    throw new Error("Not authenticated")
  }

  return null
}
