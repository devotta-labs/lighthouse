import { v } from "convex/values"

import { internal } from "./_generated/api"
import { internalMutation } from "./_generated/server"
import { runStatus } from "./schema"

const LEGACY_RUN_ERROR =
  "Run started before workflow capability tokens existed and can no longer report progress."

const BATCH_SIZE = 50

export const failRunsWithoutCapability = internalMutation({
  args: {
    status: v.optional(runStatus),
    cursor: v.optional(v.union(v.string(), v.null())),
    reconciled: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const status = args.status ?? "queued"
    let reconciled = args.reconciled ?? 0

    const page = await ctx.db
      .query("triageRuns")
      .withIndex("by_status", (q) => q.eq("status", status))
      .paginate({ cursor: args.cursor ?? null, numItems: BATCH_SIZE })

    for (const run of page.page) {
      if (run.workflowCapabilityHash) continue

      await ctx.db.patch(run._id, {
        status: "failed",
        finishedAt: Date.now(),
        error: LEGACY_RUN_ERROR,
      })

      const ticket = await ctx.db.get(run.ticketId)
      if (
        ticket &&
        ticket.latestRunId === run._id &&
        ticket.statusSource !== "human"
      ) {
        await ctx.db.patch(run.ticketId, {
          status: "failed",
          statusSource: "agent",
        })
      }

      reconciled += 1
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.migrations.failRunsWithoutCapability,
        { status, cursor: page.continueCursor, reconciled }
      )
      return { reconciled, done: false }
    }

    if (status === "queued") {
      await ctx.scheduler.runAfter(
        0,
        internal.migrations.failRunsWithoutCapability,
        { status: "running", reconciled }
      )
      return { reconciled, done: false }
    }

    return { reconciled, done: true }
  },
})
