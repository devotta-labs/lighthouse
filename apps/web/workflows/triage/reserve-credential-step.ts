import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import type { FunctionReturnType } from "convex/server";
import { FatalError } from "workflow";

import {
  triageCodexCredentialPool,
  triageConvexClient,
  triageRunId,
} from "@/lib/triage/convex";

function resolveClaim(
  claim: FunctionReturnType<typeof api.runs.claim>,
  convexRunId: string
): boolean {
  if (claim === "not_queued") {
    throw new FatalError(
      `Triage run ${convexRunId} is no longer queued and cannot start.`
    );
  }
  return claim === "claimed";
}

export async function reserveExecutionCredential(
  convexRunId: string,
  harness: ExecutionHarnessProvider,
  workflowToken: string
): Promise<boolean> {
  "use step";

  const runId = triageRunId(convexRunId);

  if (harness !== "codex") {
    const claim = await triageConvexClient().mutation(api.runs.claim, {
      runId,
      workflowToken,
    });
    return resolveClaim(claim, convexRunId);
  }

  let credentialPool: ReturnType<typeof triageCodexCredentialPool>;
  try {
    credentialPool = triageCodexCredentialPool();
  } catch (error) {
    const fatalError = new FatalError(
      error instanceof Error ? error.message : String(error)
    );
    fatalError.cause = error;
    throw fatalError;
  }

  const credential = await credentialPool.acquire(runId);
  if (!credential) {
    const run = await triageConvexClient().query(api.runs.getWorkflowStatus, {
      runId,
      workflowToken,
    });
    if (!run || (run.status !== "queued" && run.status !== "running")) {
      throw new FatalError(
        `Triage run ${convexRunId} is no longer queued and cannot start.`
      );
    }
    return false;
  }

  let claim: FunctionReturnType<typeof api.runs.claim>;
  try {
    claim = await triageConvexClient().mutation(api.runs.claim, {
      runId,
      workflowToken,
    });
  } catch (error) {
    await credentialPool.release(runId, credential).catch(() => {});
    throw error;
  }
  if (claim !== "claimed") {
    await credentialPool.release(runId, credential);
  }
  return resolveClaim(claim, convexRunId);
}
