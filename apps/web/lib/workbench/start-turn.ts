import { createHash, randomBytes } from "node:crypto";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import {
  assertVercelAuth,
  workbenchSandboxName,
} from "@workspace/workbench-agent";
import { start } from "workflow/api";

import { getToken } from "@/lib/auth-server";
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability";
import { workbenchConvexClient } from "@/lib/workbench/convex";
import { workbenchTurnWorkflow } from "@/workflows/workbench/workflow";

interface UploadedAttachment {
  fileName: string;
  storageId: Id<"_storage">;
}

interface StartTurnResult {
  error?: string;
  ok: boolean;
  runId?: string;
  turnId?: string;
}

const capability = () => {
  const token = randomBytes(32).toString("base64url");
  return {
    hash: createHash("sha256").update(token).digest("hex"),
    token,
  };
};

const startWorkflow = async (
  client: ReturnType<typeof workbenchConvexClient>,
  runId: Id<"workbenchRuns">,
  turnId: Id<"workbenchTurns">,
  workflowToken: string
): Promise<void> => {
  const workflow = await start(workbenchTurnWorkflow, [
    { convexRunId: runId, turnId, workflowToken },
  ]);
  await client.mutation(api.workbenchRuns.attachWorkflow, {
    externalSandboxName: workbenchSandboxName(runId),
    turnId,
    workflowRunId: workflow.runId,
    workflowToken,
  });
};

export const startWorkbenchRun = async (input: {
  attachments?: UploadedAttachment[];
  databaseId: Id<"databases">;
  harness: ExecutionHarnessProvider;
  prompt: string;
  version: string;
}): Promise<StartTurnResult> => {
  try {
    assertVercelAuth();
    const availability = await getExecutionHarnessAvailability(input.harness);
    if (!availability.available) {
      return { error: availability.error, ok: false };
    }
    const token = await getToken();
    if (!token) {
      return { error: "Not authenticated", ok: false };
    }
    const client = workbenchConvexClient(token);
    const workflowCapability = capability();
    const { runId, turnId } = await client.mutation(api.workbenchRuns.create, {
      attachments: input.attachments,
      databaseId: input.databaseId,
      harness: input.harness,
      prompt: input.prompt,
      version: input.version,
      workflowCapabilityHash: workflowCapability.hash,
    });
    try {
      await startWorkflow(client, runId, turnId, workflowCapability.token);
      return { ok: true, runId, turnId };
    } catch (error) {
      await client.mutation(api.workbenchRuns.failTurn, {
        error: `Workflow launch failed: ${String(error)}`,
        turnId,
        workflowToken: workflowCapability.token,
      });
      return { error: String(error), ok: false, runId, turnId };
    }
  } catch (error) {
    return { error: String(error), ok: false };
  }
};

export const enqueueWorkbenchTurn = async (input: {
  attachments?: UploadedAttachment[];
  prompt: string;
  runId: Id<"workbenchRuns">;
}): Promise<StartTurnResult> => {
  try {
    assertVercelAuth();
    const token = await getToken();
    if (!token) {
      return { error: "Not authenticated", ok: false };
    }
    const client = workbenchConvexClient(token);
    const workflowCapability = capability();
    const { turnId } = await client.mutation(api.workbenchRuns.enqueue, {
      attachments: input.attachments,
      prompt: input.prompt,
      runId: input.runId,
      workflowCapabilityHash: workflowCapability.hash,
    });
    try {
      await startWorkflow(
        client,
        input.runId,
        turnId,
        workflowCapability.token
      );
      return { ok: true, runId: input.runId, turnId };
    } catch (error) {
      await client.mutation(api.workbenchRuns.failTurn, {
        error: `Workflow launch failed: ${String(error)}`,
        turnId,
        workflowToken: workflowCapability.token,
      });
      return { error: String(error), ok: false, runId: input.runId, turnId };
    }
  } catch (error) {
    return { error: String(error), ok: false };
  }
};
