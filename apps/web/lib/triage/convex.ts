import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import {
  createConvexRunSink,
  createConvexVerifierRunSink,
  type TriageRunSink,
} from "@workspace/triage-agent";
import { convexClient } from "@/lib/convex";

export function triageRunId(convexRunId: string): Id<"triageRuns"> {
  return convexRunId as Id<"triageRuns">;
}

export function triageRunSink(
  convexRunId: string,
  workflowToken: string,
  stage: "verifier" | "triage" = "triage"
): TriageRunSink {
  return createConvexRunSink(
    convexClient(),
    triageRunId(convexRunId),
    workflowToken,
    stage
  );
}

export function verifierRunSink(convexRunId: string, workflowToken: string) {
  return createConvexVerifierRunSink(
    convexClient(),
    triageRunId(convexRunId),
    workflowToken
  );
}
