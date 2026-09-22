import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { FatalError } from "workflow";

import { codexCredentialPool, convexClient } from "@/lib/convex";

export type TriageStage = "verifier" | "triage";

export const startTriageStage = async (
  convexRunId: Id<"triageRuns">,
  workflowToken: string,
  stage: TriageStage
): Promise<void> => {
  "use step";
  await convexClient().mutation(api.runs.startStage, {
    runId: convexRunId,
    stage,
    workflowToken,
  });
};

export const completeTriageStage = async (
  convexRunId: Id<"triageRuns">,
  workflowToken: string,
  stage: TriageStage
): Promise<void> => {
  "use step";
  await convexClient().mutation(api.runs.completeStage, {
    runId: convexRunId,
    stage,
    workflowToken,
  });
};

export const requireVerifierVerdict = async (
  convexRunId: Id<"triageRuns">,
  workflowToken: string,
  jiraKey: string
): Promise<"passed" | "failed"> => {
  "use step";

  const data = await convexClient().query(api.runs.getWorkflowData, {
    runId: convexRunId,
    workflowToken,
  });

  if (!data.verifierVerdict) {
    throw new FatalError(
      `Verifier for ${jiraKey} finished without submitting a verdict.`
    );
  }

  return data.verifierVerdict.gate;
};

export const requireTriageResult = async (
  convexRunId: Id<"triageRuns">,
  workflowToken: string,
  jiraKey: string
): Promise<void> => {
  "use step";

  const data = await convexClient().query(api.runs.getWorkflowData, {
    runId: convexRunId,
    workflowToken,
  });

  if (!data.result) {
    throw new FatalError(
      `Triage agent for ${jiraKey} finished without submitting a result.`
    );
  }
};

export const finalizeGatedRun = async (
  convexRunId: Id<"triageRuns">,
  workflowToken: string
): Promise<void> => {
  "use step";
  await convexClient().mutation(api.runs.finalizeGated, {
    runId: convexRunId,
    workflowToken,
  });
};

export const finalizeTriageRun = async (
  convexRunId: Id<"triageRuns">,
  workflowToken: string
): Promise<void> => {
  "use step";
  await convexClient().mutation(api.runs.finalizeTriage, {
    runId: convexRunId,
    workflowToken,
  });
};

export const releaseExecutionCredential = async (
  convexRunId: Id<"triageRuns">,
  harness: ExecutionHarnessProvider
): Promise<void> => {
  "use step";

  if (harness !== "codex") {
    return;
  }

  const runId = convexRunId;
  const pool = codexCredentialPool();
  const credential = await pool.acquire(runId);

  if (credential) {
    await pool.release(runId, credential);
  }
};
