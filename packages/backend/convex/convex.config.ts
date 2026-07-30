import betterAuth from "@convex-dev/better-auth/convex.config"
import { defineApp } from "convex/server"
import { v } from "convex/values"

const app = defineApp({
  env: {
    SITE_URL: v.string(),
    BETTER_AUTH_SECRET: v.string(),
    TRIAGE_WORKFLOW_SECRET: v.optional(v.string()),
    CODEX_CREDENTIAL_POOL_SECRET: v.optional(v.string()),
  },
})

app.use(betterAuth)

export default app
