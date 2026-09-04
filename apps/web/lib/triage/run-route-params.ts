import { z } from "zod";

export const runRouteParamsSchema = z.object({
  jiraKey: z.string().trim().min(1),
  runId: z.string().trim().min(1),
});

export const runStageRouteParamsSchema = runRouteParamsSchema.extend({
  stage: z.enum(["verifier", "triage"]),
});
