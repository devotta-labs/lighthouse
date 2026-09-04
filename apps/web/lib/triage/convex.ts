import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import {
  type CodexCredentialPool,
  createCodexCredentialPool,
  createConvexClient,
  createConvexRunSink,
  createConvexVerifierRunSink,
  type TriageRunSink,
} from "@workspace/triage-agent";

const DEFAULT_CONVEX_URL = "http://127.0.0.1:3210";

export function triageConvexClient() {
  return createConvexClient(process.env.CONVEX_URL ?? DEFAULT_CONVEX_URL);
}

export function authenticatedTriageConvexClient(authToken: string) {
  return createConvexClient(
    process.env.CONVEX_URL ?? DEFAULT_CONVEX_URL,
    authToken
  );
}

export function triageRunId(convexRunId: string): Id<"triageRuns"> {
  return convexRunId as Id<"triageRuns">;
}

export function triageRunSink(
  convexRunId: string,
  workflowToken: string,
  stage: "verifier" | "triage" = "triage"
): TriageRunSink {
  return createConvexRunSink(
    triageConvexClient(),
    triageRunId(convexRunId),
    workflowToken,
    stage
  );
}

export function verifierRunSink(convexRunId: string, workflowToken: string) {
  return createConvexVerifierRunSink(
    triageConvexClient(),
    triageRunId(convexRunId),
    workflowToken
  );
}

export function triageCodexCredentialPool(): CodexCredentialPool {
  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;
  if (!secret) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured");
  }
  return createCodexCredentialPool(triageConvexClient(), secret);
}
