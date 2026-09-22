import { DEVELOPMENT_SEED_USER } from "../src/constants";
import { components, internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { createSeedAuth } from "./auth";

export const development = internalAction({
  args: {},
  handler: async (ctx) => {
    const response = await createSeedAuth(ctx).api.signUpEmail({
      asResponse: true,
      body: DEVELOPMENT_SEED_USER,
    });

    if (!response.ok && response.status !== 422) {
      throw new Error(
        `Could not seed the development operator user: ${response.status} ${await response.text()}`
      );
    }

    await ctx.runMutation(components.betterAuth.adapter.updateOne, {
      input: {
        model: "user",
        update: { role: "admin" },
        where: [{ field: "email", value: DEVELOPMENT_SEED_USER.email }],
      },
    });

    await ctx.runMutation(internal.migrations.failRunsWithoutCapability, {});
  },
});
