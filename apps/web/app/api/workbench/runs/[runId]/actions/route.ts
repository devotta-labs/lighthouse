import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { idSchema } from "@workspace/backend/validation";
import {
  destroyWorkbenchSandbox,
  readWorkbenchCodexAuth,
  stopWorkbenchSandbox,
} from "@workspace/workbench-agent";
import { getRun } from "workflow/api";
import { z } from "zod";
import { getToken } from "@/lib/auth-server";
import { codexCredentialPool, convexClient } from "@/lib/convex";
import { captureAppError } from "@/lib/telemetry/client";

import { readJsonRequest } from "@/lib/workbench/request-schema";
import { activateQueuedWorkbenchTurn } from "@/lib/workbench/start-turn";

const actionSchema = z.object({ action: z.enum(["cancel", "end"]) }).strict();

const checkpointCodex = async (
  runId: Id<"workbenchRuns">,
  harness: "claude-code" | "codex" | undefined
): Promise<void> => {
  if (harness !== "codex") {
    return;
  }
  const pool = codexCredentialPool();
  const authJson = await readWorkbenchCodexAuth(runId);
  if (authJson) {
    await pool.checkpoint(runId, authJson, false);
  }
};

const releaseCodex = async (
  runId: Id<"workbenchRuns">,
  harness: "claude-code" | "codex" | undefined
): Promise<void> => {
  if (harness === "codex") {
    await codexCredentialPool().releaseRun(runId);
  }
};

const cancelWorkflow = async (workflowRunId: string): Promise<void> => {
  await getRun(workflowRunId)
    .cancel()
    .catch(() => undefined);
};

const errorResponse = (error: unknown, status = 400): Response => {
  captureAppError(error);
  return Response.json({ error: String(error) }, { status });
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const parsed = actionSchema.safeParse(await readJsonRequest(request));
  if (!parsed.success) {
    return Response.json({ error: "Unknown action" }, { status: 400 });
  }
  const { runId: rawRunId } = await params;
  const runId = idSchema("workbenchRuns").parse(rawRunId);
  const client = convexClient(token);

  try {
    if (parsed.data.action === "cancel") {
      const result = await client.mutation(
        api.workbenchRuns.cancelCurrentTurn,
        { runId }
      );
      if (result.workflowRunId) {
        await cancelWorkflow(result.workflowRunId);
      }
      await checkpointCodex(runId, result.harness);
      await (result.canResume
        ? stopWorkbenchSandbox(runId)
        : destroyWorkbenchSandbox(runId));
      const activation = await activateQueuedWorkbenchTurn(client, runId);
      if (!activation.launchedTurnId) {
        await releaseCodex(runId, result.harness);
      }
      if (activation.error) {
        return errorResponse(activation.error, 500);
      }
      return Response.json({ ok: true });
    }

    const result = await client.mutation(api.workbenchRuns.end, { runId });
    await Promise.all(result.workflowRunIds.map(cancelWorkflow));
    await checkpointCodex(runId, result.harness);
    try {
      await destroyWorkbenchSandbox(runId);
      await releaseCodex(runId, result.harness);
      await client.mutation(api.workbenchRuns.finishDeleteCleanup, { runId });
    } catch (error) {
      await client.mutation(api.workbenchRuns.finishDeleteCleanup, {
        error: String(error),
        runId,
      });
      return errorResponse(error, 500);
    }
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const { runId: rawRunId } = await params;
  const runId = idSchema("workbenchRuns").parse(rawRunId);
  const client = convexClient(token);
  try {
    const result = await client.mutation(api.workbenchRuns.end, { runId });
    await Promise.all(result.workflowRunIds.map(cancelWorkflow));
    await checkpointCodex(runId, result.harness);
    try {
      await destroyWorkbenchSandbox(runId);
      await releaseCodex(runId, result.harness);
      await client.mutation(api.workbenchRuns.finishDeleteCleanup, { runId });
    } catch (error) {
      await client.mutation(api.workbenchRuns.finishDeleteCleanup, {
        error: String(error),
        runId,
      });
      return errorResponse(error, 500);
    }
    await client.mutation(api.workbenchRuns.remove, { runId });
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
