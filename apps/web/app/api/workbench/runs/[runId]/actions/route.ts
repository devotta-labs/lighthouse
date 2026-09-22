import { idSchema } from "@workspace/backend/validation";
import {
  destroyWorkbenchSandbox,
  readWorkbenchCodexAuth,
  stopWorkbenchSandbox,
} from "@workspace/workbench-agent";
import { getRun } from "workflow/api";
import { z } from "zod";

import { getSession } from "@/lib/auth-server";
import { codexCredentialPool } from "@/lib/service-caller";
import { serverCaller } from "@/lib/trpc/server";
import { readJsonRequest } from "@/lib/workbench/request-schema";
import { activateQueuedWorkbenchTurn } from "@/lib/workbench/start-turn";

const actionSchema = z.strictObject({ action: z.enum(["cancel", "end"]) });

const checkpointCodex = async (
  runId: string,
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
  runId: string,
  harness: "claude-code" | "codex" | undefined
): Promise<void> => {
  if (harness === "codex") {
    await codexCredentialPool().releaseRun(runId);
  }
};

const cancelWorkflow = async (workflowRunId: string): Promise<boolean> => {
  try {
    await getRun(workflowRunId).cancel();

    return true;
  } catch {
    return false;
  }
};

const errorResponse = (cause: unknown, status = 400): Response =>
  Response.json({ error: String(cause) }, { status });

export const POST = async (
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) => {
  if (!(await getSession())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const parsed = actionSchema.safeParse(await readJsonRequest(request));

  if (!parsed.success) {
    return Response.json({ error: "Unknown action" }, { status: 400 });
  }

  const { runId: rawRunId } = await params;
  const parsedRunId = idSchema("workbenchRuns").safeParse(rawRunId);

  if (!parsedRunId.success) {
    return errorResponse("Invalid Workbench run");
  }

  const runId = parsedRunId.data;
  const client = await serverCaller();

  try {
    if (parsed.data.action === "cancel") {
      const result = await client.workbenchRuns.cancelCurrentTurn({
        runId,
      });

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

    const result = await client.workbenchRuns.end({ runId });
    await Promise.all(result.workflowRunIds.map(cancelWorkflow));
    await checkpointCodex(runId, result.harness);

    try {
      await destroyWorkbenchSandbox(runId);
      await releaseCodex(runId, result.harness);
      await client.workbenchRuns.finishDeleteCleanup({ runId });
    } catch (error) {
      await client.workbenchRuns.finishDeleteCleanup({
        error: error instanceof Error ? error.message : String(error),
        runId,
      });

      return errorResponse(error, 500);
    }

    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
};

export const DELETE = async (
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) => {
  if (!(await getSession())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { runId: rawRunId } = await params;
  const parsedRunId = idSchema("workbenchRuns").safeParse(rawRunId);

  if (!parsedRunId.success) {
    return errorResponse("Invalid Workbench run");
  }

  const runId = parsedRunId.data;
  const client = await serverCaller();

  try {
    const result = await client.workbenchRuns.end({ runId });
    await Promise.all(result.workflowRunIds.map(cancelWorkflow));
    await checkpointCodex(runId, result.harness);

    try {
      await destroyWorkbenchSandbox(runId);
      await releaseCodex(runId, result.harness);
      await client.workbenchRuns.finishDeleteCleanup({ runId });
    } catch (error) {
      await client.workbenchRuns.finishDeleteCleanup({
        error: error instanceof Error ? error.message : String(error),
        runId,
      });

      return errorResponse(error, 500);
    }

    await client.workbenchRuns.remove({ runId });

    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
};
