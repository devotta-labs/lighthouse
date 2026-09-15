import { createHash, randomBytes } from "node:crypto";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { assertVercelAuth } from "@workspace/workbench-agent";
import { ConvexError } from "convex/values";
import { start } from "workflow/api";
import { convexClient } from "@/lib/convex";
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability";
import type { StartTurnResult } from "./request-schema";

interface UploadedAttachment {
  uploadId: Id<"workbenchUploads">;
}

interface WorkflowCapability {
  hash: string;
  token: string;
}

type WorkbenchClient = ReturnType<typeof convexClient>;

const CLEANUP_POLL_INTERVAL_MS = 250;
const CLEANUP_POLL_ATTEMPTS = 120;

const delay = async (milliseconds: number): Promise<void> =>
  await new Promise((resolve) => setTimeout(resolve, milliseconds));

const failedTurnResult = (
  error: unknown
): Extract<StartTurnResult, { ok: false }> => {
  if (
    error instanceof ConvexError &&
    typeof error.data === "object" &&
    error.data !== null &&
    !Array.isArray(error.data) &&
    error.data.code === "harness_disabled" &&
    typeof error.data.message === "string"
  ) {
    return {
      code: "harness_disabled",
      error: error.data.message,
      ok: false,
    };
  }
  return { error: String(error), ok: false };
};

export const createWorkflowCapability = (): WorkflowCapability => {
  const token = randomBytes(32).toString("base64url");
  return {
    hash: createHash("sha256").update(token).digest("hex"),
    token,
  };
};

const startWorkflow = async (
  client: WorkbenchClient,
  runId: Id<"workbenchRuns">,
  turnId: Id<"workbenchTurns">,
  workflowToken: string
): Promise<void> => {
  const { workbenchTurnWorkflow } = await import(
    "@/workflows/workbench/workflow"
  );
  const workflow = await start(workbenchTurnWorkflow, [
    { convexRunId: runId, turnId, workflowToken },
  ]);
  try {
    await client.mutation(api.workbenchRuns.attachWorkflow, {
      turnId,
      workflowRunId: workflow.runId,
      workflowToken,
    });
  } catch (error) {
    await workflow.cancel().catch(() => undefined);
    throw error;
  }
};

export const launchPromotedWorkbenchTurns = async (
  client: WorkbenchClient,
  runId: Id<"workbenchRuns">,
  firstTurnId: Id<"workbenchTurns">,
  firstWorkflowToken: string
): Promise<{ error?: string; launchedTurnId?: Id<"workbenchTurns"> }> => {
  let turnId = firstTurnId;
  let workflowToken = firstWorkflowToken;
  let lastError: string | undefined;

  while (true) {
    const launchState = await client.query(api.workbenchRuns.turnLaunchState, {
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
      lastError = `Workflow launch failed: ${String(error)}`;
      const nextCapability = createWorkflowCapability();
      const failure = await client.mutation(api.workbenchRuns.failTurn, {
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
  runId: Id<"workbenchRuns">
): Promise<{ error?: string; launchedTurnId?: Id<"workbenchTurns"> }> => {
  const capability = createWorkflowCapability();
  for (let attempt = 0; attempt < CLEANUP_POLL_ATTEMPTS; attempt += 1) {
    const activation = await client.mutation(
      api.workbenchRuns.activateNextQueuedTurn,
      {
        runId,
        workflowCapabilityHash: capability.hash,
        workflowCapabilityToken: capability.token,
      }
    );
    if (activation.state === "cleanup") {
      await delay(CLEANUP_POLL_INTERVAL_MS);
      continue;
    }
    if (activation.state === "disabled") {
      return { error: activation.error };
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

export const startWorkbenchRun = async (input: {
  attachments?: UploadedAttachment[];
  authToken: string;
  databaseId?: Id<"databases">;
  harness: ExecutionHarnessProvider;
  prompt: string;
}): Promise<StartTurnResult> => {
  try {
    assertVercelAuth();
    const availability = await getExecutionHarnessAvailability(input.harness);
    if (!availability.available) {
      return { error: availability.error, ok: false };
    }
    const client = convexClient(input.authToken);
    const workflowCapability = createWorkflowCapability();
    const { runId, turnId } = await client.mutation(api.workbenchRuns.create, {
      attachmentUploadIds: input.attachments?.map(({ uploadId }) => uploadId),
      databaseId: input.databaseId,
      harness: input.harness,
      prompt: input.prompt,
      workflowCapabilityHash: workflowCapability.hash,
      workflowCapabilityToken: workflowCapability.token,
    });
    const launch = await launchPromotedWorkbenchTurns(
      client,
      runId,
      turnId,
      workflowCapability.token
    );
    return launch.launchedTurnId
      ? { ok: true, runId, turnId }
      : {
          error: launch.error ?? "Workflow launch did not return a turn",
          ok: false,
          runId,
          turnId,
        };
  } catch (error) {
    return failedTurnResult(error);
  }
};

export const enqueueWorkbenchTurn = async (input: {
  attachments?: UploadedAttachment[];
  authToken: string;
  prompt: string;
  runId: Id<"workbenchRuns">;
}): Promise<StartTurnResult> => {
  try {
    assertVercelAuth();
    const client = convexClient(input.authToken);
    const workflowCapability = createWorkflowCapability();
    const { startedTurnId, turnId } = await client.mutation(
      api.workbenchRuns.enqueue,
      {
        attachmentUploadIds: input.attachments?.map(({ uploadId }) => uploadId),
        prompt: input.prompt,
        runId: input.runId,
        workflowCapabilityHash: workflowCapability.hash,
        workflowCapabilityToken: workflowCapability.token,
      }
    );
    if (!startedTurnId) {
      return { ok: true, runId: input.runId, turnId };
    }
    const launch = await launchPromotedWorkbenchTurns(
      client,
      input.runId,
      startedTurnId,
      workflowCapability.token
    );
    return launch.launchedTurnId
      ? { ok: true, runId: input.runId, turnId }
      : {
          error: launch.error ?? "Workflow launch did not return a turn",
          ok: false,
          runId: input.runId,
          turnId,
        };
  } catch (error) {
    return failedTurnResult(error);
  }
};
