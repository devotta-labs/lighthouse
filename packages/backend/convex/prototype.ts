import { v } from "convex/values";
import { query } from "./_generated/server";

export const dashboardData = query({
  args: { jiraKey: v.string() },
  handler: async (ctx, { jiraKey }) => {
    const ticket = await ctx.db
      .query("tickets")
      .withIndex("by_jiraKey", (q) => q.eq("jiraKey", jiraKey))
      .unique();
    if (ticket === null) {
      return null;
    }
    const runs = await ctx.db
      .query("triageRuns")
      .withIndex("by_ticketId", (q) => q.eq("ticketId", ticket._id))
      .order("desc")
      .collect();
    const enrichedRuns = await Promise.all(
      runs.map(async (run) => {
        const artifactRows = await ctx.db
          .query("artifacts")
          .withIndex("by_runId", (q) => q.eq("runId", run._id))
          .collect();
        const artifacts = await Promise.all(
          artifactRows.map(async (artifact) => ({
            ...artifact,
            url: await ctx.storage.getUrl(artifact.storageId),
          }))
        );
        const feedback = await ctx.db
          .query("harnessFeedback")
          .withIndex("by_runId", (q) => q.eq("runId", run._id))
          .collect();
        return {
          ...run,
          artifacts,
          feedback,
          workflowCapabilityHash: undefined,
        };
      })
    );
    return { runs: enrichedRuns, ticket };
  },
});
