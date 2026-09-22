import { v } from "convex/values";

import {
  harborAuthorizationSchema,
  harborStartRunSchema,
} from "../src/triage-schemas";
import { idSchema } from "../src/validation";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  httpAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { createAuth, HARBOR_API_KEY_CONFIG_ID } from "./auth";
import { requireHarnessEnabled } from "./harnessSettings";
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
    await requireHarnessEnabled(ctx, args.harness);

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

const isAuthorized = async (
  ctx: Parameters<typeof createAuth>[0],
  apiKey: string,
  permission: HarborPermission
): Promise<boolean> => {
  const result = await createAuth(ctx).api.verifyApiKey({
    body: {
      configId: HARBOR_API_KEY_CONFIG_ID,
      key: apiKey,
      permissions: { triage: [permission] },
    },
  });

  return result.valid === true;
};

const apiKeyFrom = (request: Request): string | null => {
  const apiKey = request.headers.get("x-api-key")?.trim();

  return apiKey || null;
};

const unauthorized = (message = "Invalid Harbor API key."): Response =>
  Response.json({ error: message }, { status: 401 });

export const authorize = httpAction(async (ctx, request) => {
  const apiKey = apiKeyFrom(request);

  if (!apiKey) {
    return unauthorized("Missing Harbor API key.");
  }

  const parsed = harborAuthorizationSchema.safeParse(
    await (async () => {
      try {
        return await request.json();
      } catch {
        return null;
      }
    })()
  );

  if (!parsed.success) {
    return Response.json(
      {
        error:
          parsed.error.issues[0]?.path[0] === "workflowRunId"
            ? "Invalid workflow access request."
            : "Permission must be start or read.",
      },
      { status: 400 }
    );
  }

  const body = parsed.data;

  if (!(await isAuthorized(ctx, apiKey, body.permission))) {
    return unauthorized();
  }

  if (
    body.workflowRunId !== undefined &&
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

export const startRun = httpAction(async (ctx, request) => {
  const apiKey = apiKeyFrom(request);

  if (!apiKey) {
    return unauthorized("Missing Harbor API key.");
  }

  if (!(await isAuthorized(ctx, apiKey, "start"))) {
    return unauthorized();
  }

  const parsed = harborStartRunSchema.safeParse(
    await (async () => {
      try {
        return await request.json();
      } catch {
        return null;
      }
    })()
  );

  if (!parsed.success) {
    return Response.json(
      { error: "Invalid triage run payload." },
      { status: 400 }
    );
  }

  const result = await ctx.runMutation(
    internal.harbor.startRunInternal,
    parsed.data
  );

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

  const runId = new URL(request.url).pathname.split("/").findLast(Boolean);

  if (!runId) {
    return Response.json({ error: "Missing run id." }, { status: 400 });
  }

  try {
    const result = await ctx.runQuery(internal.harbor.getRunInternal, {
      runId: idSchema("triageRuns").parse(runId),
    });

    return result
      ? Response.json(result)
      : Response.json({ error: "Run not found." }, { status: 404 });
  } catch {
    return Response.json({ error: "Invalid run id." }, { status: 400 });
  }
});
