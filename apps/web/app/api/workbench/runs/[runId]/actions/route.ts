import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import {
  destroyWorkbenchSandbox,
  readWorkbenchCodexAuth,
  stopWorkbenchSandbox,
} from "@workspace/workbench-agent";
import { getRun } from "workflow/api";

import { getToken, isAuthenticated } from "@/lib/auth-server";
import {
  workbenchConvexClient,
  workbenchCredentialPool,
} from "@/lib/workbench/convex";

const checkpointAndReleaseCodex = async (
  runId: Id<"workbenchRuns">,
  harness: "claude-code" | "codex" | undefined,
  sandboxName: string | undefined
): Promise<void> => {
  if (harness !== "codex") {
    return;
  }
  const pool = workbenchCredentialPool();
  const lease = await pool.acquire(runId);
  if (!lease) {
    return;
  }
  const authJson = sandboxName
    ? await readWorkbenchCodexAuth(sandboxName).catch(() => undefined)
    : undefined;
  if (authJson) {
    await pool.saveAndRelease(runId, lease, authJson);
  } else {
    await pool.release(runId, lease);
  }
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
  } | null;
  if (body?.action !== "cancel" && body?.action !== "end") {
    return Response.json({ error: "Unknown action" }, { status: 400 });
  }
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const { runId: rawRunId } = await params;
  const runId = rawRunId as Id<"workbenchRuns">;
  const client = workbenchConvexClient(token);
  if (body.action === "cancel") {
    const result = await client.mutation(api.workbenchRuns.cancelCurrentTurn, {
      runId,
    });
    if (result.workflowRunId) {
      await getRun(result.workflowRunId)
        .cancel()
        .catch(() => {});
    }
    await checkpointAndReleaseCodex(
      runId,
      result.harness,
      result.externalSandboxName
    ).catch(() => {});
    await stopWorkbenchSandbox(result.externalSandboxName).catch(() => {});
    await client.mutation(api.workbenchRuns.promoteQueuedTurn, { runId });
    return Response.json({ ok: true });
  }
  const result = await client.mutation(api.workbenchRuns.end, { runId });
  await Promise.all(
    (result.workflowRunIds ?? []).map(async (workflowRunId) => {
      await getRun(workflowRunId)
        .cancel()
        .catch(() => {});
    })
  );
  await checkpointAndReleaseCodex(
    runId,
    result.harness,
    result.externalSandboxName
  ).catch(() => {});
  await destroyWorkbenchSandbox(result.externalSandboxName).catch(() => {});
  return Response.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const { runId: rawRunId } = await params;
  const runId = rawRunId as Id<"workbenchRuns">;
  const client = workbenchConvexClient(token);
  try {
    const result = await client.mutation(api.workbenchRuns.end, { runId });
    await Promise.all(
      (result.workflowRunIds ?? []).map(async (workflowRunId) => {
        await getRun(workflowRunId)
          .cancel()
          .catch(() => {});
      })
    );
    await checkpointAndReleaseCodex(
      runId,
      result.harness,
      result.externalSandboxName
    ).catch(() => {});
    await destroyWorkbenchSandbox(result.externalSandboxName).catch(() => {});
    await client.mutation(api.workbenchRuns.remove, { runId });
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: String(error) }, { status: 400 });
  }
}
