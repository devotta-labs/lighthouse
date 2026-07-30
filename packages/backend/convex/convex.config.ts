import { defineApp } from "convex/server"
import { v } from "convex/values"

import betterAuth from "./betterAuth/convex.config"

const app = defineApp({
  env: {
    SITE_URL: v.string(),
    BETTER_AUTH_SECRET: v.string(),
    CODEX_CREDENTIAL_POOL_SECRET: v.optional(v.string()),
    SEED_USER_EMAIL: v.optional(v.string()),
    SEED_USER_PASSWORD: v.optional(v.string()),
  },
})

app.use(betterAuth)

export default app
