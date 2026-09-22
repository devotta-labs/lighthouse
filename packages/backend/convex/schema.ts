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

export const workbenchRunStatus = v.union(
  v.literal("queued"),
  v.literal("running"),
  v.literal("idle"),
  v.literal("ended"),
  v.literal("failed")
);

export const workbenchTurnStatus = v.union(
  v.literal("queued"),
  v.literal("running"),
  v.literal("finished"),
  v.literal("cancelled"),
  v.literal("failed")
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

export const triageStage = v.union(v.literal("verifier"), v.literal("triage"));

export const stageStatus = v.union(
  v.literal("pending"),
  v.literal("running"),
  v.literal("succeeded"),
  v.literal("failed"),
  v.literal("skipped")
);

export const runStage = v.object({
  error: v.optional(v.string()),
  finishedAt: v.optional(v.number()),
  startedAt: v.optional(v.number()),
  status: stageStatus,
});

const legacyVerifierVerdict = v.object({
  relatedItems: v.array(
    v.object({
      confidence: v.union(
        v.literal("high"),
        v.literal("medium"),
        v.literal("low")
      ),
      rationale: v.string(),
      relation: v.union(v.literal("potential_duplicate"), v.literal("related")),
      snippet: v.optional(v.string()),
      source: v.union(
        v.literal("jira"),
        v.literal("community"),
        v.literal("other")
      ),
      title: v.string(),
      url: v.string(),
    })
  ),
  gate: v.union(v.literal("passed"), v.literal("failed")),
  rationale: v.string(),
  sources: v.array(v.object({ title: v.string(), url: v.string() })),
  summary: v.string(),
});

const gradedReferenceFields = {
  rationale: v.string(),
  snippet: v.optional(v.string()),
  title: v.string(),
  url: v.string(),
};

const duplicateReferenceFields = {
  ...gradedReferenceFields,
  relation: v.literal("potential_duplicate"),
  source: v.literal("jira"),
};

const gradedVerifierVerdict = legacyVerifierVerdict
  .omit("relatedItems")
  .extend({
    rubricVersion: v.literal(1),
    relatedItems: v.array(
      v.union(
        v.object({ ...duplicateReferenceFields, grade: v.literal("A") }),
        v.object({
          ...duplicateReferenceFields,
          grade: v.literal("B"),
          missingEvidence: v.string(),
        }),
        v.object({
          ...duplicateReferenceFields,
          grade: v.literal("C"),
          conflictingEvidence: v.string(),
        }),
        v.object({
          ...gradedReferenceFields,
          grade: v.union(v.literal("A"), v.literal("B"), v.literal("C")),
          relation: v.literal("related"),
          source: v.union(
            v.literal("jira"),
            v.literal("community"),
            v.literal("other")
          ),
        })
      )
    ),
  });

// Keep historical verdicts and in-flight legacy agents compatible; never regrade them.
export const verifierVerdict = v.union(
  gradedVerifierVerdict,
  legacyVerifierVerdict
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
  runAttempts: defineTable({
    target: v.union(v.id("triageRuns"), v.id("workbenchTurns")),
    stepId: v.string(),
    attempt: v.number(),
    stage: v.string(),
    workflowRunId: v.string(),
    status: v.union(
      v.literal("started"),
      v.literal("finished"),
      v.literal("failed")
    ),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
    error: v.optional(v.string()),
  })
    .index("by_target_step_attempt", ["target", "stepId", "attempt"])
    .index("by_startedAt", ["startedAt"]),

  artifacts: defineTable({
    displayName: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    runId: v.union(v.id("triageRuns"), v.id("workbenchRuns")),
    storageId: v.id("_storage"),
  }).index("by_runId", ["runId"]),

  codexCredentials: defineTable({
    authJson: v.string(),
    leasedByRunId: v.optional(
      v.union(v.id("triageRuns"), v.id("workbenchRuns"))
    ),
    name: v.string(),
    updatedAt: v.number(),
  })
    .index("by_name", ["name"])
    .index("by_leasedByRunId", ["leasedByRunId"]),

  harnessSettings: defineTable({
    disabled: v.boolean(),
    provider: executionHarnessProvider,
    reason: v.optional(v.string()),
    updatedAt: v.number(),
    updatedByName: v.optional(v.string()),
    updatedByUserId: v.optional(v.string()),
  }).index("by_provider", ["provider"]),

  harnessFeedback: defineTable({
    category: harnessFeedbackCategory,
    detail: v.string(),
    runId: v.id("triageRuns"),
    stage: v.optional(triageStage),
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
    .index("by_email", ["email"])
    .index("by_consumedAt", ["consumedAt"]),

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
    rerunNote: v.optional(v.string()),
    result: v.optional(runResult),
    skipVerifier: v.optional(v.boolean()),
    // Keep this optional until wipeRunsForVerifierPipeline has run everywhere.
    // New runs always write both stages; the compatibility reader handles
    // legacy runs during the widen-migrate-narrow rollout window.
    stages: v.optional(
      v.object({
        triage: runStage,
        verifier: runStage,
      })
    ),
    startedAt: v.optional(v.number()),
    startedByUserId: v.optional(v.string()),
    status: runStatus,
    ticketId: v.id("tickets"),
    ticketSnapshot,
    workflowCapabilityHash: v.optional(v.string()),
    workflowRunId: v.optional(v.string()),
    verifierVerdict: v.optional(verifierVerdict),
  })
    .index("by_ticketId", ["ticketId"])
    .index("by_workflowRunId", ["workflowRunId"])
    .index("by_status", ["status"])
    .index("by_harness_and_status", ["harness", "status"]),

  databases: defineTable({
    addedByUserId: v.string(),
    addedByName: v.optional(v.string()),
    dumpUrl: v.string(),
    name: v.string(),
  }),

  workbenchRuns: defineTable({
    cleanupError: v.optional(v.string()),
    cleanupKind: v.optional(v.union(v.literal("stop"), v.literal("delete"))),
    cleanupStartedAt: v.optional(v.number()),
    // Legacy fields retained temporarily so existing documents continue to
    // validate. New code neither writes nor exposes them.
    codexAuthJson: v.optional(v.string()),
    databaseId: v.optional(v.id("databases")),
    databaseName: v.optional(v.string()),
    dumpUrl: v.optional(v.string()),
    externalSandboxName: v.optional(v.string()),
    harness: executionHarnessProvider,
    idleStopScheduledId: v.optional(v.id("_scheduled_functions")),
    lastTurnFinishedAt: v.optional(v.number()),
    name: v.optional(v.string()),
    prompt: v.string(),
    sandboxState: v.optional(
      v.union(v.literal("running"), v.literal("stopped"))
    ),
    sharedInstances: v.optional(
      v.array(
        v.object({
          expiresAt: v.number(),
          port: v.number(),
          sharedAt: v.number(),
          url: v.string(),
        })
      )
    ),
    startedByUserId: v.string(),
    startedByName: v.optional(v.string()),
    status: workbenchRunStatus,
    // Remove after migrations.removeWorkbenchRunVersion completes everywhere.
    version: v.optional(v.string()),
    workflowCapabilityHash: v.optional(v.string()),
  })
    .index("by_status", ["status", "lastTurnFinishedAt"])
    .index("by_cleanupKind", ["cleanupKind", "cleanupStartedAt"])
    .index("by_startedByUserId", ["startedByUserId"]),

  workbenchTurns: defineTable({
    attachments: v.optional(
      v.array(
        v.object({
          fileName: v.string(),
          storageId: v.id("_storage"),
          uploadId: v.optional(v.id("workbenchUploads")),
        })
      )
    ),
    error: v.optional(v.string()),
    finalResponse: v.optional(v.string()),
    finishedAt: v.optional(v.number()),
    hasTranscript: v.optional(v.boolean()),
    index: v.number(),
    prompt: v.string(),
    // SDK-owned persisted JSON. Validate with resumeSessionStateSchema on both
    // write and read; expose the parsed type through workflowData.
    resumeFrom: v.optional(v.any()),
    runId: v.id("workbenchRuns"),
    startedAt: v.number(),
    status: workbenchTurnStatus,
    workflowCapabilityHash: v.optional(v.string()),
    workflowCapabilityToken: v.optional(v.string()),
    workflowRunId: v.optional(v.string()),
  })
    .index("by_runId", ["runId", "index"])
    .index("by_runId_and_status_and_index", ["runId", "status", "index"]),

  workbenchMessages: defineTable({
    index: v.number(),
    message: v.any(),
    runId: v.id("workbenchRuns"),
    turnId: v.id("workbenchTurns"),
  })
    .index("by_turnId", ["turnId", "index"])
    .index("by_runId", ["runId"]),

  workbenchUploads: defineTable({
    consumedAt: v.optional(v.number()),
    contentType: v.string(),
    createdAt: v.number(),
    fileName: v.string(),
    ownerUserId: v.string(),
    size: v.number(),
    status: v.union(
      v.literal("pending"),
      v.literal("ready"),
      v.literal("consumed")
    ),
    storageId: v.optional(v.id("_storage")),
  })
    .index("by_ownerUserId_and_status", ["ownerUserId", "status"])
    .index("by_status_and_createdAt", ["status", "createdAt"])
    .index("by_storageId", ["storageId"]),

  userProfiles: defineTable({
    onboardingCompletedAt: v.optional(v.number()),
    tokenIdentifier: v.string(),
  }).index("by_tokenIdentifier", ["tokenIdentifier"]),
});
