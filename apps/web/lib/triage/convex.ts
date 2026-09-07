import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { idSchema } from "@workspace/backend/validation";
import {
  createConvexRunSink,
  createConvexVerifierRunSink,
  type TriageRunSink,
} from "@workspace/triage-agent";
import { convexClient } from "@/lib/convex";

export function triageRunId(convexRunId: string): Id<"triageRuns"> {
  return idSchema("triageRuns").parse(convexRunId);
}

export function triageRunSink(
  convexRunId: Id<"triageRuns">,
  workflowToken: string,
  stage: "verifier" | "triage" = "triage"
): TriageRunSink {
  return createConvexRunSink(convexClient(), convexRunId, workflowToken, stage);
}

export function verifierRunSink(
  convexRunId: Id<"triageRuns">,
  workflowToken: string
) {
  return createConvexVerifierRunSink(
    convexClient(),
    convexRunId,
    workflowToken
  );
}
