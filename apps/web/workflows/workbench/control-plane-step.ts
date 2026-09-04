import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import { api } from "@workspace/backend/convex/_generated/api";
import {
  destroyWorkbenchSandbox,
  readWorkbenchCodexAuth,
  stopWorkbenchSandbox,
} from "@workspace/workbench-agent";
import {
  workbenchConvexClient,
  workbenchCredentialPool,
  workbenchRunId,
  workbenchTurnId,
} from "@/lib/workbench/convex";
import {
  createWorkflowCapability,
  launchPromotedWorkbenchTurns,
} from "@/lib/workbench/start-turn";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

export async function completeWorkbenchTurn(
  input: WorkbenchTurnWorkflowInput,
  state: HarnessWorkflowState
): Promise<void> {
  "use step";
  if (!state.resumeFrom) {
    throw new Error("Workbench turn finished without resumable session state");
  }
  const client = workbenchConvexClient();
  const data = await client.query(api.workbenchRuns.workflowData, {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
  const nextCapability = createWorkflowCapability();
  const completion = await client.mutation(api.workbenchRuns.completeTurn, {
    nextWorkflowCapabilityHash: nextCapability.hash,
    nextWorkflowCapabilityToken: nextCapability.token,
    resumeFrom: state.resumeFrom,
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
  if (!completion.completed) {
    return;
  }
  let activeNextTurn = false;
  if (completion.nextTurnId && completion.nextWorkflowToken) {
    const launch = await launchPromotedWorkbenchTurns(
      client,
      workbenchRunId(input.convexRunId),
      completion.nextTurnId,
      completion.nextWorkflowToken
    );
    activeNextTurn = Boolean(launch.launchedTurnId);
  }
  if (data.run.harness === "codex") {
    const codexAuthJson = await readWorkbenchCodexAuth(input.convexRunId);
    if (codexAuthJson) {
      await workbenchCredentialPool().checkpoint(
        workbenchRunId(input.convexRunId),
        codexAuthJson,
        !activeNextTurn
      );
    } else if (!activeNextTurn) {
      await workbenchCredentialPool().releaseRun(
        workbenchRunId(input.convexRunId)
      );
    }
  }
}

export async function failWorkbenchTurn(
  input: WorkbenchTurnWorkflowInput,
  error: string
): Promise<void> {
  "use step";
  const client = workbenchConvexClient();
  const status = await client.query(api.workbenchRuns.turnStatus, {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
  if (status !== "queued" && status !== "running" && status !== "failed") {
    return;
  }
  const data = await client.query(api.workbenchRuns.workflowData, {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
  if (status === "running") {
    if (data.run.harness === "codex") {
      const authJson = await readWorkbenchCodexAuth(input.convexRunId);
      if (authJson) {
        await workbenchCredentialPool().checkpoint(
          workbenchRunId(input.convexRunId),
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
  const failure = await client.mutation(api.workbenchRuns.failTurn, {
    error,
    nextWorkflowCapabilityHash: nextCapability.hash,
    nextWorkflowCapabilityToken: nextCapability.token,
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
  if (failure.nextTurnId && failure.nextWorkflowToken) {
    const launch = await launchPromotedWorkbenchTurns(
      client,
      workbenchRunId(input.convexRunId),
      failure.nextTurnId,
      failure.nextWorkflowToken
    );
    if (launch.launchedTurnId) {
      return;
    }
  }
  if (data.run.harness === "codex") {
    await workbenchCredentialPool().releaseRun(
      workbenchRunId(input.convexRunId)
    );
  }
}

export async function workbenchTurnStatus(input: WorkbenchTurnWorkflowInput) {
  "use step";
  return await workbenchConvexClient().query(api.workbenchRuns.turnStatus, {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
}

export async function workbenchWorkflowData(input: WorkbenchTurnWorkflowInput) {
  "use step";
  return await workbenchConvexClient().query(api.workbenchRuns.workflowData, {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
}
