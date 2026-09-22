import migrations from "@convex-dev/migrations/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

import betterAuth from "./betterAuth/convex.config";

const app = defineApp({
  env: {
    BETTER_AUTH_SECRET: v.string(),
    CODEX_CREDENTIAL_POOL_SECRET: v.optional(v.string()),
    SITE_URL: v.string(),
  },
});

app.use(betterAuth);

app.use(migrations);

export default app;
