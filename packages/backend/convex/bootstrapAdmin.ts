import { v } from "convex/values";

import { components } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { createSeedAuth } from "./auth";

const PASSWORD_BYTES = 24;

const generatePassword = (): string => {
  const bytes = new Uint8Array(PASSWORD_BYTES);
  crypto.getRandomValues(bytes);

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    ""
  );
};

export const createAdmin = internalAction({
  args: { email: v.string(), name: v.string() },
  handler: async (ctx, args): Promise<{ email: string; password: string }> => {
    const email = args.email.trim().toLowerCase();
    const password = generatePassword();

    const response = await createSeedAuth(ctx).api.signUpEmail({
      asResponse: true,
      body: { email, name: args.name, password },
    });

    if (!response.ok) {
      throw new Error(
        `Could not create the admin user: ${response.status} ${await response.text()}`
      );
    }

    await ctx.runMutation(components.betterAuth.adapter.updateOne, {
      input: {
        model: "user",
        update: { role: "admin" },
        where: [{ field: "email", value: email }],
      },
    });

    return { email, password };
  },
});
