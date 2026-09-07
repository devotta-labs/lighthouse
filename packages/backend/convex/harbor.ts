import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  httpAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";

import { createAuth, HARBOR_API_KEY_CONFIG_ID } from "./auth";
import { executionHarnessProvider, ticketSnapshot } from "./schema";

const ticketFields = v.object({
  issueType: v.optional(v.string()),
  jiraKey: v.string(),
  jiraUrl: v.string(),
  summary: v.string(),
});

export const startRunInternal = internalMutation({
  args: {
    harness: executionHarnessProvider,
    ticket: ticketFields,
    ticketSnapshot,
    workflowCapabilityHash: v.string(),
  },
  handler: async (ctx, args) => {
    const existingTicket = await ctx.db
      .query("tickets")
      .withIndex("by_jiraKey", (query) =>
        query.eq("jiraKey", args.ticket.jiraKey)
      )
      .unique();

    let ticketId: Id<"tickets">;
    let participantUserIds: string[];
    if (existingTicket) {
      ticketId = existingTicket._id;
      participantUserIds = existingTicket.participantUserIds ?? [];
      await ctx.db.patch(ticketId, {
        issueType: args.ticket.issueType,
        jiraUrl: args.ticket.jiraUrl,
        summary: args.ticket.summary,
      });
    } else {
      participantUserIds = [];
      ticketId = await ctx.db.insert("tickets", {
        ...args.ticket,
        participantUserIds,
        status: "open",
        statusChangedAt: Date.now(),
      });
    }

    const runId = await ctx.db.insert("triageRuns", {
      harness: args.harness,
      skipVerifier: true,
      stages: {
        triage: { status: "pending" },
        verifier: { status: "skipped" },
      },
      status: "queued",
      ticketId,
      ticketSnapshot: args.ticketSnapshot,
      workflowCapabilityHash: args.workflowCapabilityHash,
    });
    await ctx.db.patch(ticketId, {
      latestHarness: args.harness,
      latestRunId: runId,
      participantUserIds,
      status: "queued",
      statusChangedAt: Date.now(),
      statusSource: "agent",
    });

    return { runId, ticketId };
  },
});

export const getRunInternal = internalQuery({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);
    if (!run) {
      return null;
    }

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_runId", (query) => query.eq("runId", args.runId))
      .collect();
    const safeRun = { ...run, workflowCapabilityHash: undefined };

    return {
      artifacts: await Promise.all(
        artifacts.map(async (artifact) => ({
          ...artifact,
          url: await ctx.storage.getUrl(artifact.storageId),
        }))
      ),
      run: safeRun,
    };
  },
});

type HarborPermission = "start" | "read";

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
  });
  return result.valid === true;
}

function apiKeyFrom(request: Request): string | null {
  const apiKey = request.headers.get("x-api-key")?.trim();
  return apiKey || null;
}

function unauthorized(message = "Invalid Harbor API key."): Response {
  return Response.json({ error: message }, { status: 401 });
}

export const authorize = httpAction(async (ctx, request) => {
  const apiKey = apiKeyFrom(request);
  if (!apiKey) {
    return unauthorized("Missing Harbor API key.");
  }

  const body = (await request.json().catch(() => null)) as {
    permission?: unknown;
    workflowRunId?: unknown;
  } | null;
  if (body?.permission !== "start" && body?.permission !== "read") {
    return Response.json(
      { error: "Permission must be start or read." },
      { status: 400 }
    );
  }

  if (
    body.workflowRunId !== undefined &&
    (typeof body.workflowRunId !== "string" || body.permission !== "read")
  ) {
    return Response.json(
      { error: "Invalid workflow access request." },
      { status: 400 }
    );
  }
  if (!(await isAuthorized(ctx, apiKey, body.permission))) {
    return unauthorized();
  }
  if (
    typeof body.workflowRunId === "string" &&
    !(await ctx.runQuery(internal.runs.hasWorkflowInternal, {
      workflowRunId: body.workflowRunId,
    }))
  ) {
    return Response.json(
      { error: "Triage workflow not found." },
      { status: 404 }
    );
  }
  return Response.json({ authorized: true });
});

interface StartRunBody {
  harness?: unknown;
  ticket?: {
    jiraKey?: unknown;
    summary?: unknown;
    jiraUrl?: unknown;
    issueType?: unknown;
  };
  ticketSnapshot?: {
    summary?: unknown;
    description?: unknown;
    comments?: unknown;
    affectedVersions?: unknown;
  };
  workflowCapabilityHash?: unknown;
}

function validStartRunBody(body: StartRunBody | null): body is {
  ticket: {
    jiraKey: string;
    summary: string;
    jiraUrl: string;
    issueType?: string;
  };
  ticketSnapshot: {
    summary: string;
    description: string;
    comments: Array<{ author: string; body: string }>;
    affectedVersions: string[];
  };
  harness: "claude-code" | "codex";
  workflowCapabilityHash: string;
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
  );
}

export const startRun = httpAction(async (ctx, request) => {
  const apiKey = apiKeyFrom(request);
  if (!apiKey) {
    return unauthorized("Missing Harbor API key.");
  }
  if (!(await isAuthorized(ctx, apiKey, "start"))) {
    return unauthorized();
  }

  const body = (await request.json().catch(() => null)) as StartRunBody | null;
  if (!validStartRunBody(body)) {
    return Response.json(
      { error: "Invalid triage run payload." },
      { status: 400 }
    );
  }

  const result = await ctx.runMutation(internal.harbor.startRunInternal, body);
  return Response.json(result, { status: 201 });
});

export const getRun = httpAction(async (ctx, request) => {
  const apiKey = apiKeyFrom(request);
  if (!apiKey) {
    return unauthorized("Missing Harbor API key.");
  }
  if (!(await isAuthorized(ctx, apiKey, "read"))) {
    return unauthorized();
  }

  const runId = new URL(request.url).pathname.split("/").filter(Boolean).at(-1);
  if (!runId) {
    return Response.json({ error: "Missing run id." }, { status: 400 });
  }

  try {
    const result = await ctx.runQuery(internal.harbor.getRunInternal, {
      runId: runId as Id<"triageRuns">,
    });
    return result
      ? Response.json(result)
      : Response.json({ error: "Run not found." }, { status: 404 });
  } catch {
    return Response.json({ error: "Invalid run id." }, { status: 400 });
  }
});
