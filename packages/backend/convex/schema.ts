import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"

export const ticketStatus = v.union(
  v.literal("open"),
  v.literal("queued"),
  v.literal("triaging"),
  v.literal("reproduced"),
  v.literal("notReproducible"),
  v.literal("needsHuman"),
  v.literal("failed"),
  v.literal("closed")
)

export const statusSource = v.union(v.literal("agent"), v.literal("human"))

export const runStatus = v.union(
  v.literal("queued"),
  v.literal("running"),
  v.literal("cancelling"),
  v.literal("succeeded"),
  v.literal("failed")
)

export const executionHarnessProvider = v.union(
  v.literal("claude-code"),
  v.literal("codex")
)

export const overallVerdict = v.union(
  v.literal("reproduced"),
  v.literal("notReproducible"),
  v.literal("needsHuman")
)

export const checkVerdict = v.union(
  v.literal("reproduced"),
  v.literal("notReproduced"),
  v.literal("skipped")
)

export const harnessFeedbackCategory = v.union(
  v.literal("environment"),
  v.literal("tooling"),
  v.literal("instructions")
)

export const ticketSnapshot = v.object({
  summary: v.string(),
  description: v.string(),
  comments: v.array(
    v.object({
      author: v.string(),
      body: v.string(),
    })
  ),
  affectedVersions: v.array(v.string()),
})

export const runResult = v.object({
  overallVerdict,
  summary: v.string(),
  checks: v.array(
    v.object({
      dhis2Version: v.string(),
      apps: v.array(
        v.object({
          id: v.string(),
          version: v.string(),
        })
      ),
      verdict: checkVerdict,
      details: v.string(),
    })
  ),
})

export default defineSchema({
  tickets: defineTable({
    jiraKey: v.string(),
    summary: v.string(),
    jiraUrl: v.string(),
    issueType: v.optional(v.string()),
    status: ticketStatus,
    statusSource: v.optional(statusSource),
    latestRunId: v.optional(v.id("triageRuns")),
  })
    .index("by_jiraKey", ["jiraKey"])
    .index("by_status", ["status"]),

  triageRuns: defineTable({
    ticketId: v.id("tickets"),
    harness: v.optional(executionHarnessProvider),
    status: runStatus,
    ticketSnapshot,
    workflowCapabilityHash: v.optional(v.string()),
    workflowRunId: v.optional(v.string()),
    externalSandboxName: v.optional(v.string()),
    startedAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
    error: v.optional(v.string()),
    result: v.optional(runResult),
  })
    .index("by_ticketId", ["ticketId"])
    .index("by_status", ["status"])
    .index("by_harness_and_status", ["harness", "status"]),

  artifacts: defineTable({
    runId: v.id("triageRuns"),
    displayName: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
  }).index("by_runId", ["runId"]),

  harnessFeedback: defineTable({
    runId: v.id("triageRuns"),
    ticketId: v.id("tickets"),
    category: harnessFeedbackCategory,
    summary: v.string(),
    detail: v.string(),
  })
    .index("by_runId", ["runId"])
    .index("by_category", ["category"]),

  userProfiles: defineTable({
    tokenIdentifier: v.string(),
    onboardingCompletedAt: v.optional(v.number()),
  }).index("by_tokenIdentifier", ["tokenIdentifier"]),

  codexCredentials: defineTable({
    name: v.string(),
    authJson: v.string(),
    leasedByRunId: v.optional(v.id("triageRuns")),
    updatedAt: v.number(),
  })
    .index("by_name", ["name"])
    .index("by_leasedByRunId", ["leasedByRunId"]),
})
