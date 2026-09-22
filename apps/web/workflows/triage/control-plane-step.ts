import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { FatalError } from "workflow";

import { codexCredentialPool, serviceCaller } from "@/lib/service-caller";

export type TriageStage = "verifier" | "triage";

export const startTriageStage = async (
  convexRunId: string,
  workflowToken: string,
  stage: TriageStage
): Promise<void> => {
  "use step";
  await serviceCaller().runs.startStage({
    runId: convexRunId,
    stage,
    workflowToken,
  });
};

export const completeTriageStage = async (
  convexRunId: string,
  workflowToken: string,
  stage: TriageStage
): Promise<void> => {
  "use step";
  await serviceCaller().runs.completeStage({
    runId: convexRunId,
    stage,
    workflowToken,
  });
};

export const requireVerifierVerdict = async (
  convexRunId: string,
  workflowToken: string,
  jiraKey: string
): Promise<"passed" | "failed"> => {
  "use step";

  const data = await serviceCaller().runs.getWorkflowData({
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
  convexRunId: string,
  workflowToken: string,
  jiraKey: string
): Promise<void> => {
  "use step";

  const data = await serviceCaller().runs.getWorkflowData({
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
  convexRunId: string,
  workflowToken: string
): Promise<void> => {
  "use step";
  await serviceCaller().runs.finalizeGated({
    runId: convexRunId,
    workflowToken,
  });
};

export const finalizeTriageRun = async (
  convexRunId: string,
  workflowToken: string
): Promise<void> => {
  "use step";
  await serviceCaller().runs.finalizeTriage({
    runId: convexRunId,
    workflowToken,
  });
};

export const releaseExecutionCredential = async (
  convexRunId: string,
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
