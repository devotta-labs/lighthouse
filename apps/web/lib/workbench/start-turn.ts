import { createHash, randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

import { assertVercelAuth } from "@workspace/workbench-agent";
import { start } from "workflow/api";

import type { serviceCaller } from "@/lib/service-caller";
/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */

interface WorkflowCapability {
  hash: string;
  token: string;
}

export type WorkbenchClient = ReturnType<typeof serviceCaller>;

const CLEANUP_POLL_INTERVAL_MS = 250;

const CLEANUP_POLL_ATTEMPTS = 120;

const queryTurnLaunchState = async (
  client: WorkbenchClient,
  turnId: string,
  workflowToken: string
) => {
  try {
    return await client.workbenchRuns.turnLaunchState({
      turnId,
      workflowToken,
    });
  } catch {
    return null;
  }
};

export const createWorkflowCapability = (): WorkflowCapability => {
  const token = randomBytes(32).toString("base64url");

  return {
    hash: createHash("sha256").update(token).digest("hex"),
    token,
  };
};

const cancelQuietly = async (workflow: {
  cancel: () => Promise<void>;
}): Promise<boolean> => {
  try {
    await workflow.cancel();

    return true;
  } catch {
    return false;
  }
};

const startWorkflow = async (
  client: WorkbenchClient,
  runId: string,
  turnId: string,
  workflowToken: string
): Promise<void> => {
  const { workbenchTurnWorkflow } =
    await import("@/workflows/workbench/workflow");

  const workflow = await start(workbenchTurnWorkflow, [
    { convexRunId: runId, turnId, workflowToken },
  ]);

  try {
    await client.workbenchRuns.attachWorkflow({
      turnId,
      workflowRunId: workflow.runId,
      workflowToken,
    });
  } catch (error) {
    const latest = await queryTurnLaunchState(client, turnId, workflowToken);

    if (latest?.workflowRunId) {
      if (latest.workflowRunId !== workflow.runId) {
        await cancelQuietly(workflow);
      }

      return;
    }

    await cancelQuietly(workflow);

    throw error;
  }
};

export const launchPromotedWorkbenchTurns = async (
  client: WorkbenchClient,
  runId: string,
  firstTurnId: string,
  firstWorkflowToken: string
): Promise<{ error?: string; launchedTurnId?: string }> => {
  let turnId = firstTurnId;
  let workflowToken = firstWorkflowToken;
  let lastError: string | undefined;

  while (true) {
    const launchState = await client.workbenchRuns.turnLaunchState({
      turnId,
      workflowToken,
    });

    if (launchState.workflowRunId) {
      return { launchedTurnId: turnId };
    }

    if (launchState.status !== "queued" && launchState.status !== "running") {
      return {
        error: `Turn is ${launchState.status}, expected queued or running`,
      };
    }

    try {
      await startWorkflow(client, runId, turnId, workflowToken);

      return { launchedTurnId: turnId };
    } catch (error) {
      const latest = await queryTurnLaunchState(client, turnId, workflowToken);

      if (latest?.workflowRunId) {
        return { launchedTurnId: turnId };
      }

      lastError = `Workflow launch failed: ${String(error)}`;
      const nextCapability = createWorkflowCapability();

      const failure = await client.workbenchRuns.failTurn({
        error: lastError,
        nextWorkflowCapabilityHash: nextCapability.hash,
        nextWorkflowCapabilityToken: nextCapability.token,
        turnId,
        workflowToken,
      });

      if (!(failure.nextTurnId && failure.nextWorkflowToken)) {
        return { error: lastError };
      }

      turnId = failure.nextTurnId;
      workflowToken = failure.nextWorkflowToken;
    }
  }
};

export const activateQueuedWorkbenchTurn = async (
  client: WorkbenchClient,
  runId: string
): Promise<{ error?: string; launchedTurnId?: string }> => {
  const capability = createWorkflowCapability();

  for (let attempt = 0; attempt < CLEANUP_POLL_ATTEMPTS; attempt += 1) {
    const activation = await client.workbenchRuns.activateNextQueuedTurn({
      runId,
      workflowCapabilityHash: capability.hash,
      workflowCapabilityToken: capability.token,
    });

    if (activation.state === "cleanup") {
      await delay(CLEANUP_POLL_INTERVAL_MS);
      continue;
    }

    if (activation.state === "disabled") {
      return {};
    }

    if (activation.state === "started") {
      return await launchPromotedWorkbenchTurns(
        client,
        runId,
        activation.turnId,
        capability.token
      );
    }

    return {};
  }

  return { error: "Timed out waiting for sandbox cleanup" };
};

export const launchWorkbenchTurn = async (input: {
  client: WorkbenchClient;
  runId: string;
  turnId: string;
  workflowToken: string;
}): Promise<{ error?: string; ok: boolean }> => {
  try {
    assertVercelAuth();

    const launch = await launchPromotedWorkbenchTurns(
      input.client,
      input.runId,
      input.turnId,
      input.workflowToken
    );

    return launch.launchedTurnId
      ? { ok: true }
      : {
          error: launch.error ?? "Workflow launch did not return a turn",
          ok: false,
        };
  } catch (error) {
    return { error: String(error), ok: false };
  }
};
