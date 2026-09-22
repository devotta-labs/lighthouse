import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { idSchema } from "@workspace/backend/validation";
import type { TriageRunSink } from "@workspace/triage-agent";
import {
  createConvexRunSink,
  createConvexVerifierRunSink,
} from "@workspace/triage-agent";

import { convexClient } from "@/lib/convex";

export const triageRunId = (convexRunId: string): Id<"triageRuns"> =>
  idSchema("triageRuns").parse(convexRunId);

export const triageRunSink = (
  convexRunId: Id<"triageRuns">,
  workflowToken: string,
  stage: "verifier" | "triage" = "triage"
): TriageRunSink =>
  createConvexRunSink(convexClient(), convexRunId, workflowToken, stage);

export const verifierRunSink = (
  convexRunId: Id<"triageRuns">,
  workflowToken: string
) => createConvexVerifierRunSink(convexClient(), convexRunId, workflowToken);
