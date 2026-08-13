import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { FatalError } from "workflow";

import {
  triageCodexCredentialPool,
  triageConvexClient,
  triageRunId,
} from "@/lib/triage/convex";

export type TriageStage = "verifier" | "triage";

export async function startTriageStage(
  convexRunId: string,
  workflowToken: string,
  stage: TriageStage
): Promise<void> {
  "use step";
  await triageConvexClient().mutation(api.runs.startStage, {
    runId: triageRunId(convexRunId),
    stage,
    workflowToken,
  });
}

export async function completeTriageStage(
  convexRunId: string,
  workflowToken: string,
  stage: TriageStage
): Promise<void> {
  "use step";
  await triageConvexClient().mutation(api.runs.completeStage, {
    runId: triageRunId(convexRunId),
    stage,
    workflowToken,
  });
}

export async function requireVerifierVerdict(
  convexRunId: string,
  workflowToken: string,
  jiraKey: string
): Promise<"passed" | "failed"> {
  "use step";
  const data = await triageConvexClient().query(api.runs.getWorkflowData, {
    runId: triageRunId(convexRunId),
    workflowToken,
  });
  if (!data.verifierVerdict) {
    throw new FatalError(
      `Verifier for ${jiraKey} finished without submitting a verdict.`
    );
  }
  return data.verifierVerdict.gate;
}

export async function requireTriageResult(
  convexRunId: string,
  workflowToken: string,
  jiraKey: string
): Promise<void> {
  "use step";
  const data = await triageConvexClient().query(api.runs.getWorkflowData, {
    runId: triageRunId(convexRunId),
    workflowToken,
  });
  if (!data.result) {
    throw new FatalError(
      `Triage agent for ${jiraKey} finished without submitting a result.`
    );
  }
}

export async function finalizeGatedRun(
  convexRunId: string,
  workflowToken: string
): Promise<void> {
  "use step";
  await triageConvexClient().mutation(api.runs.finalizeGated, {
    runId: triageRunId(convexRunId),
    workflowToken,
  });
}

export async function finalizeTriageRun(
  convexRunId: string,
  workflowToken: string
): Promise<void> {
  "use step";
  await triageConvexClient().mutation(api.runs.finalizeTriage, {
    runId: triageRunId(convexRunId),
    workflowToken,
  });
}

export async function releaseExecutionCredential(
  convexRunId: string,
  harness: ExecutionHarnessProvider
): Promise<void> {
  "use step";
  if (harness !== "codex") {
    return;
  }
  const runId = triageRunId(convexRunId);
  const pool = triageCodexCredentialPool();
  const credential = await pool.acquire(runId);
  if (credential) {
    await pool.release(runId, credential);
  }
}
