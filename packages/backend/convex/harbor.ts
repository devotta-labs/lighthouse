import type { Id } from "./_generated/dataModel"
import { internal } from "./_generated/api"
import {
  httpAction,
  internalMutation,
  internalQuery,
} from "./_generated/server"
import { v } from "convex/values"

import { HARBOR_API_KEY_CONFIG_ID, createAuth } from "./auth"
import { executionHarnessProvider, ticketSnapshot } from "./schema"

const ticketFields = v.object({
  jiraKey: v.string(),
  summary: v.string(),
  jiraUrl: v.string(),
  issueType: v.optional(v.string()),
})

export const startRunInternal = internalMutation({
  args: {
    ticket: ticketFields,
    ticketSnapshot,
    harness: executionHarnessProvider,
    workflowCapabilityHash: v.string(),
  },
  handler: async (ctx, args) => {
    const existingTicket = await ctx.db
      .query("tickets")
      .withIndex("by_jiraKey", (query) =>
        query.eq("jiraKey", args.ticket.jiraKey)
      )
      .unique()

    let ticketId: Id<"tickets">
    if (existingTicket) {
      ticketId = existingTicket._id
      await ctx.db.patch(ticketId, {
        summary: args.ticket.summary,
        jiraUrl: args.ticket.jiraUrl,
        issueType: args.ticket.issueType,
      })
    } else {
      ticketId = await ctx.db.insert("tickets", {
        ...args.ticket,
        status: "open",
      })
    }

    const runId = await ctx.db.insert("triageRuns", {
      ticketId,
      harness: args.harness,
      status: "queued",
      ticketSnapshot: args.ticketSnapshot,
      workflowCapabilityHash: args.workflowCapabilityHash,
    })
    const ticket = await ctx.db.get(ticketId)
    await ctx.db.patch(
      ticketId,
      ticket?.statusSource === "human"
        ? { latestRunId: runId }
        : {
            status: "queued",
            statusSource: "agent",
            latestRunId: runId,
          }
    )

    return { ticketId, runId }
  },
})

export const getRunInternal = internalQuery({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId)
    if (!run) return null

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_runId", (query) => query.eq("runId", args.runId))
      .collect()
    const safeRun = { ...run, workflowCapabilityHash: undefined }

    return {
      run: safeRun,
      artifacts: await Promise.all(
        artifacts.map(async (artifact) => ({
          ...artifact,
          url: await ctx.storage.getUrl(artifact.storageId),
        }))
      ),
    }
  },
})

type HarborPermission = "start" | "read"

async function isAuthorized(
  ctx: Parameters<typeof createAuth>[0],
  apiKey: string,
  permission: HarborPermission
): Promise<boolean> {
  const result = await createAuth(ctx).api.verifyApiKey({
    body: {
      configId: HARBOR_API_KEY_CONFIG_ID,
      key: apiKey,
      permissions: { triage: [permission] },
    },
  })
  return result.valid === true
}

function apiKeyFrom(request: Request): string | null {
  const apiKey = request.headers.get("x-api-key")?.trim()
  return apiKey || null
}

function unauthorized(message = "Invalid Harbor API key."): Response {
  return Response.json({ error: message }, { status: 401 })
}

export const authorize = httpAction(async (ctx, request) => {
  const apiKey = apiKeyFrom(request)
  if (!apiKey) return unauthorized("Missing Harbor API key.")

  const body = (await request.json().catch(() => null)) as {
    permission?: unknown
  } | null
  if (body?.permission !== "start" && body?.permission !== "read") {
    return Response.json(
      { error: "Permission must be start or read." },
      { status: 400 }
    )
  }

  return (await isAuthorized(ctx, apiKey, body.permission))
    ? Response.json({ authorized: true })
    : unauthorized()
})

type StartRunBody = {
  ticket?: {
    jiraKey?: unknown
    summary?: unknown
    jiraUrl?: unknown
    issueType?: unknown
  }
  ticketSnapshot?: {
    summary?: unknown
    description?: unknown
    comments?: unknown
    affectedVersions?: unknown
  }
  harness?: unknown
  workflowCapabilityHash?: unknown
}

function validStartRunBody(body: StartRunBody | null): body is {
  ticket: {
    jiraKey: string
    summary: string
    jiraUrl: string
    issueType?: string
  }
  ticketSnapshot: {
    summary: string
    description: string
    comments: Array<{ author: string; body: string }>
    affectedVersions: string[]
  }
  harness: "claude-code" | "codex"
  workflowCapabilityHash: string
} {
  return Boolean(
    body &&
    typeof body.ticket?.jiraKey === "string" &&
    typeof body.ticket.summary === "string" &&
    typeof body.ticket.jiraUrl === "string" &&
    (body.ticket.issueType === undefined ||
      typeof body.ticket.issueType === "string") &&
    typeof body.ticketSnapshot?.summary === "string" &&
    typeof body.ticketSnapshot.description === "string" &&
    Array.isArray(body.ticketSnapshot.comments) &&
    body.ticketSnapshot.comments.every(
      (comment) =>
        comment !== null &&
        typeof comment === "object" &&
        typeof (comment as { author?: unknown }).author === "string" &&
        typeof (comment as { body?: unknown }).body === "string"
    ) &&
    Array.isArray(body.ticketSnapshot.affectedVersions) &&
    body.ticketSnapshot.affectedVersions.every(
      (version) => typeof version === "string"
    ) &&
    (body.harness === "claude-code" || body.harness === "codex") &&
    typeof body.workflowCapabilityHash === "string" &&
    /^[0-9a-f]{64}$/.test(body.workflowCapabilityHash)
  )
}

export const startRun = httpAction(async (ctx, request) => {
  const apiKey = apiKeyFrom(request)
  if (!apiKey) return unauthorized("Missing Harbor API key.")
  if (!(await isAuthorized(ctx, apiKey, "start"))) return unauthorized()

  const body = (await request.json().catch(() => null)) as StartRunBody | null
  if (!validStartRunBody(body)) {
    return Response.json(
      { error: "Invalid triage run payload." },
      { status: 400 }
    )
  }

  const result = await ctx.runMutation(internal.harbor.startRunInternal, body)
  return Response.json(result, { status: 201 })
})

export const getRun = httpAction(async (ctx, request) => {
  const apiKey = apiKeyFrom(request)
  if (!apiKey) return unauthorized("Missing Harbor API key.")
  if (!(await isAuthorized(ctx, apiKey, "read"))) return unauthorized()

  const runId = new URL(request.url).pathname.split("/").filter(Boolean).at(-1)
  if (!runId) {
    return Response.json({ error: "Missing run id." }, { status: 400 })
  }

  try {
    const result = await ctx.runQuery(internal.harbor.getRunInternal, {
      runId: runId as Id<"triageRuns">,
    })
    return result
      ? Response.json(result)
      : Response.json({ error: "Run not found." }, { status: 404 })
  } catch {
    return Response.json({ error: "Invalid run id." }, { status: 400 })
  }
})
