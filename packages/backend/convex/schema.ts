import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const ticketStatus = v.union(
  v.literal("open"),
  v.literal("queued"),
  v.literal("triaging"),
  v.literal("reproduced"),
  v.literal("notReproducible"),
  v.literal("needsHuman"),
  v.literal("failed"),
  v.literal("closed")
);

export const statusSource = v.union(v.literal("agent"), v.literal("human"));

export const runStatus = v.union(
  v.literal("queued"),
  v.literal("running"),
  v.literal("cancelling"),
  v.literal("succeeded"),
  v.literal("failed")
);

export const executionHarnessProvider = v.union(
  v.literal("claude-code"),
  v.literal("codex")
);

export const overallVerdict = v.union(
  v.literal("reproduced"),
  v.literal("notReproducible"),
  v.literal("needsHuman")
);

export const checkVerdict = v.union(
  v.literal("reproduced"),
  v.literal("notReproduced"),
  v.literal("skipped")
);

export const harnessFeedbackCategory = v.union(
  v.literal("environment"),
  v.literal("tooling"),
  v.literal("instructions")
);

export const ticketSnapshot = v.object({
  affectedVersions: v.array(v.string()),
  comments: v.array(
    v.object({
      author: v.string(),
      body: v.string(),
    })
  ),
  description: v.string(),
  summary: v.string(),
});

export const runResult = v.object({
  checks: v.array(
    v.object({
      apps: v.array(
        v.object({
          id: v.string(),
          version: v.string(),
        })
      ),
      details: v.string(),
      dhis2Version: v.string(),
      verdict: checkVerdict,
    })
  ),
  overallVerdict,
  summary: v.string(),
});

export default defineSchema({
  artifacts: defineTable({
    displayName: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    runId: v.id("triageRuns"),
    storageId: v.id("_storage"),
  }).index("by_runId", ["runId"]),

  codexCredentials: defineTable({
    authJson: v.string(),
    leasedByRunId: v.optional(v.id("triageRuns")),
    name: v.string(),
    updatedAt: v.number(),
  })
    .index("by_name", ["name"])
    .index("by_leasedByRunId", ["leasedByRunId"]),

  harnessFeedback: defineTable({
    category: harnessFeedbackCategory,
    detail: v.string(),
    runId: v.id("triageRuns"),
    summary: v.string(),
    ticketId: v.id("tickets"),
  })
    .index("by_runId", ["runId"])
    .index("by_category", ["category"]),

  invites: defineTable({
    consumedAt: v.optional(v.number()),
    email: v.string(),
    expiresAt: v.number(),
    token: v.string(),
  })
    .index("by_token", ["token"])
    .index("by_email", ["email"]),

  tickets: defineTable({
    issueType: v.optional(v.string()),
    jiraKey: v.string(),
    jiraUrl: v.string(),
    latestHarness: v.optional(executionHarnessProvider),
    latestRunId: v.optional(v.id("triageRuns")),
    participantUserIds: v.optional(v.array(v.string())),
    status: ticketStatus,
    statusChangedAt: v.optional(v.number()),
    statusSource: v.optional(statusSource),
    summary: v.string(),
  })
    .index("by_jiraKey", ["jiraKey"])
    .index("by_status", ["status"]),

  triageRuns: defineTable({
    error: v.optional(v.string()),
    externalSandboxName: v.optional(v.string()),
    finishedAt: v.optional(v.number()),
    harness: v.optional(executionHarnessProvider),
    result: v.optional(runResult),
    startedAt: v.optional(v.number()),
    startedByUserId: v.optional(v.string()),
    status: runStatus,
    ticketId: v.id("tickets"),
    ticketSnapshot,
    workflowCapabilityHash: v.optional(v.string()),
    workflowRunId: v.optional(v.string()),
  })
    .index("by_ticketId", ["ticketId"])
    .index("by_status", ["status"])
    .index("by_harness_and_status", ["harness", "status"]),

  userProfiles: defineTable({
    onboardingCompletedAt: v.optional(v.number()),
    tokenIdentifier: v.string(),
  }).index("by_tokenIdentifier", ["tokenIdentifier"]),
});
