import { SEED_USER_NAME } from "../src/constants"
import { internal } from "./_generated/api"
import { env, internalAction, internalMutation } from "./_generated/server"
import { createSeedAuth } from "./auth"

export const run = internalAction({
  args: {},
  handler: async (ctx) => {
    const email = env.SEED_USER_EMAIL
    const password = env.SEED_USER_PASSWORD

    if (!email || !password) {
      console.warn(
        "Skipping operator seed: set SEED_USER_EMAIL and SEED_USER_PASSWORD on this deployment to create the first operator."
      )
    } else {
      const response = await createSeedAuth(ctx).api.signUpEmail({
        body: { name: SEED_USER_NAME, email, password },
        asResponse: true,
      })
      if (!response.ok && response.status !== 422) {
        throw new Error(
          `Could not seed the operator user: ${response.status} ${await response.text()}`
        )
      }
    }

    await ctx.runMutation(internal.migrations.failRunsWithoutCapability, {})
    await ctx.runMutation(internal.seed.tickets)
  },
})

export const tickets = internalMutation({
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
