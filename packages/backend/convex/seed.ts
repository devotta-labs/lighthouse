import { internalMutation } from "./_generated/server"

export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("tickets").first()
    if (existing) return

    const samples = [
      {
        jiraKey: "DHIS2-18231",
        summary: "Tracked entity attributes not saving in Capture app",
        status: "open" as const,
      },
      {
        jiraKey: "DHIS2-18204",
        summary: "Program rule expressions fail on org unit level filters",
        status: "triaging" as const,
      },
      {
        jiraKey: "DHIS2-18187",
        summary: "Data entry form freezes when switching periods quickly",
        status: "triaging" as const,
      },
      {
        jiraKey: "DHIS2-18150",
        summary: "Event date resets to today after validation error",
        status: "reproduced" as const,
      },
      {
        jiraKey: "DHIS2-18122",
        summary: "Duplicate enrollments created on slow connections",
        status: "notReproducible" as const,
      },
      {
        jiraKey: "DHIS2-18098",
        summary: "Charts render blank in dashboard after upgrade",
        status: "needsHuman" as const,
      },
      {
        jiraKey: "DHIS2-18076",
        summary: "Import summary counts mismatch for tracker payloads",
        status: "failed" as const,
      },
    ]

    for (const sample of samples) {
      await ctx.db.insert("tickets", {
        ...sample,
        jiraUrl: `https://dhis2.atlassian.net/browse/${sample.jiraKey}`,
        issueType: "Bug",
      })
    }
  },
})
