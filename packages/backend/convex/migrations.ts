import { internalMutation } from "./_generated/server"

const LEGACY_RUN_ERROR =
  "Run started before workflow capability tokens existed and can no longer report progress."

export const failRunsWithoutCapability = internalMutation({
  args: {},
  handler: async (ctx) => {
    let reconciled = 0

    for (const status of ["queued", "running"] as const) {
      const runs = await ctx.db
        .query("triageRuns")
        .withIndex("by_status", (q) => q.eq("status", status))
        .collect()

      for (const run of runs) {
        if (run.workflowCapabilityHash) continue

        await ctx.db.patch(run._id, {
          status: "failed",
          finishedAt: Date.now(),
          error: LEGACY_RUN_ERROR,
        })

        const ticket = await ctx.db.get(run.ticketId)
        if (ticket && ticket.statusSource !== "human") {
          await ctx.db.patch(run.ticketId, {
            status: "failed",
            statusSource: "agent",
          })
        }

        reconciled += 1
      }
    }

    return { reconciled }
  },
})
