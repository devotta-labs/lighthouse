import { eq } from "drizzle-orm";

import { userProfiles } from "../../db/schema";
import { authedMutationProcedure, publicProcedure, router } from "../init";

export const onboardingRouter = router({
  complete: authedMutationProcedure.mutation(async ({ ctx }) => {
    const [profile] = await ctx.db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, ctx.user.id))
      .limit(1);

    if (profile) {
      if (profile.onboardingCompletedAt === null) {
        await ctx.db
          .update(userProfiles)
          .set({ onboardingCompletedAt: Date.now() })
          .where(eq(userProfiles.id, profile.id));
      }

      return null;
    }

    await ctx.db
      .insert(userProfiles)
      .values({ onboardingCompletedAt: Date.now(), userId: ctx.user.id });

    return null;
  }),

  status: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.user) {
      return null;
    }

    const [profile] = await ctx.db
      .select({ onboardingCompletedAt: userProfiles.onboardingCompletedAt })
      .from(userProfiles)
      .where(eq(userProfiles.userId, ctx.user.id))
      .limit(1);

    return { completed: (profile?.onboardingCompletedAt ?? null) !== null };
  }),
});
