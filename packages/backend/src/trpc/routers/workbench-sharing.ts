import { z } from "zod";

import { shareInstance, unshareInstance } from "../../server/workbench/sharing";
import { publicProcedure, router } from "../init";

const shareInputSchema = z.object({
  port: z.number().optional(),
  turnId: z.uuid(),
  workflowToken: z.string(),
});

export const workbenchSharingRouter = router({
  shareInstance: publicProcedure
    .input(shareInputSchema)
    .mutation(async ({ ctx, input }) => await shareInstance(ctx.db, input)),

  unshareInstance: publicProcedure
    .input(shareInputSchema)
    .mutation(async ({ ctx, input }) => await unshareInstance(ctx.db, input)),
});
