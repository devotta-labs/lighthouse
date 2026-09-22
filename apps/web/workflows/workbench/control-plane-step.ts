import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import type { TriageUIMessage } from "@workspace/triage-agent";
import {
  destroyWorkbenchSandbox,
  readWorkbenchCodexAuth,
  stopWorkbenchSandbox,
} from "@workspace/workbench-agent";

import { codexCredentialPool, serviceCaller } from "@/lib/service-caller";
import {
  createWorkflowCapability,
  launchPromotedWorkbenchTurns,
} from "@/lib/workbench/start-turn";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

export const completeWorkbenchTurn = async (
  input: WorkbenchTurnWorkflowInput,
  state: HarnessWorkflowState,
  transcript: {
    finalResponse?: string;
    messages?: TriageUIMessage[];
  } | null
): Promise<void> => {
  "use step";

  if (!state.resumeFrom) {
    throw new Error("Workbench turn finished without resumable session state");
  }

  const client = serviceCaller();

  const data = await client.workbenchRuns.workflowData({
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  });

  const nextCapability = createWorkflowCapability();

  const completion = await client.workbenchRuns.completeTurn({
    nextWorkflowCapabilityHash: nextCapability.hash,
    nextWorkflowCapabilityToken: nextCapability.token,
    resumeFrom: state.resumeFrom,
    transcript:
      transcript &&
      (transcript.messages !== undefined ||
        transcript.finalResponse !== undefined)
        ? transcript
        : undefined,
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  });

  if (!completion.completed) {
    return;
  }

  let activeNextTurn = false;

  if (completion.nextTurnId && completion.nextWorkflowToken) {
    const launch = await launchPromotedWorkbenchTurns(
      client,
      input.convexRunId,
      completion.nextTurnId,
      completion.nextWorkflowToken
    );

    activeNextTurn = Boolean(launch.launchedTurnId);
  }

  if (data.run.harness === "codex") {
    const codexAuthJson = await readWorkbenchCodexAuth(input.convexRunId);

    if (codexAuthJson) {
      await codexCredentialPool().checkpoint(
        input.convexRunId,
        codexAuthJson,
        !activeNextTurn
      );
    } else if (!activeNextTurn) {
      await codexCredentialPool().releaseRun(input.convexRunId);
    }
  }
};

export const failWorkbenchTurn = async (
  input: WorkbenchTurnWorkflowInput,
  error: string
): Promise<void> => {
  "use step";
  const client = serviceCaller();

  const status = await client.workbenchRuns.turnStatus({
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  });

  if (status !== "queued" && status !== "running" && status !== "failed") {
    return;
  }

  const data = await client.workbenchRuns.workflowData({
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  });

  if (status === "running") {
    if (data.run.harness === "codex") {
      const authJson = await readWorkbenchCodexAuth(input.convexRunId);

      if (authJson) {
        await codexCredentialPool().checkpoint(
          input.convexRunId,
          authJson,
          false
        );
      }
    }

    await (data.resumeFrom
      ? stopWorkbenchSandbox(input.convexRunId)
      : destroyWorkbenchSandbox(input.convexRunId));
  }

  const nextCapability = createWorkflowCapability();

  const failure = await client.workbenchRuns.failTurn({
    error,
    nextWorkflowCapabilityHash: nextCapability.hash,
    nextWorkflowCapabilityToken: nextCapability.token,
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  });

  if (failure.nextTurnId && failure.nextWorkflowToken) {
    const launch = await launchPromotedWorkbenchTurns(
      client,
      input.convexRunId,
      failure.nextTurnId,
      failure.nextWorkflowToken
    );

    if (launch.launchedTurnId) {
      return;
    }
  }

  if (data.run.harness === "codex") {
    await codexCredentialPool().releaseRun(input.convexRunId);
  }
};

export const workbenchTurnStatus = async (
  input: WorkbenchTurnWorkflowInput
) => {
  "use step";

  return await serviceCaller().workbenchRuns.turnStatus({
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  });
};

export const workbenchWorkflowData = async (
  input: WorkbenchTurnWorkflowInput
) => {
  "use step";

  return await serviceCaller().workbenchRuns.workflowData({
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  });
};
