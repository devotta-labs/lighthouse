import { idSchema } from "@workspace/backend/validation";
import type { TriageRunSink, VerifierRunSink } from "@workspace/triage-agent";
import {
  createTriageRunSink,
  createVerifierRunSink,
} from "@workspace/triage-agent";

import { serviceCaller } from "@/lib/service-caller";

export const triageRunId = (convexRunId: string): string =>
  idSchema("triageRuns").parse(convexRunId);

export const triageRunSink = (
  convexRunId: string,
  workflowToken: string,
  stage: "verifier" | "triage" = "triage"
): TriageRunSink =>
  createTriageRunSink(serviceCaller(), convexRunId, workflowToken, stage);

export const verifierRunSink = (
  convexRunId: string,
  workflowToken: string
): VerifierRunSink =>
  createVerifierRunSink(serviceCaller(), convexRunId, workflowToken);
